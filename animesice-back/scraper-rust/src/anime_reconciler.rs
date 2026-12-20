#![forbid(unsafe_code)]

use std::{
    collections::{BTreeSet, HashMap, HashSet},
    io::{self, Read, Write},
    process::ExitCode,
    time::SystemTime,
};

use reconcile_core::{
    CandidateMatcher, CanonicalId, ConflictResolver, IdentityStore, LinkRelation, MatchCandidate,
    MatchDecision, Reconciler, SourceKey, SourceRecord, Thresholds,
};
use reconcile_matchers::{
    jaro_winkler_similarity, normalize_anime_title, normalize_text, numeric_similarity,
    title_similarity, WeightedMatcher,
};
use reconcile_store::InMemoryStore;
use serde::{Deserialize, Serialize};

/// Protocol version supported by this binary.
const PROTOCOL_VERSION: u32 = 1;

/// Default automatic-match threshold.
/// Requires strong title agreement plus corroborating metadata (or exact title match).
const DEFAULT_AUTO_MATCH: f32 = 0.82;

/// Default minimum score required to queue a candidate for human review.
const DEFAULT_REVIEW: f32 = 0.60;

/// Default minimum lead over the second-best candidate required for automatic matching.
const DEFAULT_MIN_GAP: f32 = 0.15;

/// Component weights used by `WeightedMatcher`.
const WEIGHT_TITLE: f32 = 0.60;
const WEIGHT_YEAR: f32 = 0.15;
const WEIGHT_STUDIO: f32 = 0.15;
const WEIGHT_FORMAT: f32 = 0.10;

const BLOCKING_STOPWORDS: &[&str] = &[
    "the",
    "and",
    "for",
    "with",
    "from",
    "season",
    "part",
    "dublado",
    "legendado",
    "anime",
    "movie",
    "ova",
    "ona",
];

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct ThresholdsDto {
    auto_match: f32,
    review: f32,
    min_gap: f32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, Eq, PartialEq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
enum RelationDto {
    Exact,
    PartOf,
}

#[derive(Clone, Debug, Deserialize, Serialize, Eq, PartialEq)]
#[serde(rename_all = "camelCase")]
struct SourceKeyDto {
    provider: String,
    external_id: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CandidateDto {
    provider: String,
    external_id: String,
    #[serde(default)]
    relation: Option<RelationDto>,
    #[serde(default)]
    season: Option<u16>,
    title: String,
    #[serde(default)]
    aliases: Vec<String>,
    #[serde(default)]
    year: Option<i32>,
    #[serde(default)]
    studios: Vec<String>,
    #[serde(default)]
    format: Option<String>,
    #[serde(default)]
    episode_count: Option<u32>,
    #[serde(default)]
    known_links: Vec<SourceKeyDto>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReconcileItemRequest {
    anime_id: String,
    title: String,
    #[serde(default)]
    aliases: Vec<String>,
    #[serde(default)]
    year: Option<i32>,
    #[serde(default)]
    studios: Vec<String>,
    #[serde(default)]
    format: Option<String>,
    #[serde(default)]
    episode_count: Option<u32>,
    #[serde(default)]
    known_links: Vec<SourceKeyDto>,
    #[serde(default)]
    relation: Option<RelationDto>,
    #[serde(default)]
    season: Option<u16>,
    #[serde(default)]
    candidates: Vec<CandidateDto>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReconcileBatchRequest {
    protocol_version: u32,
    #[serde(default)]
    thresholds: Option<ThresholdsDto>,
    items: Vec<ReconcileItemRequest>,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct ScoreComponentDto {
    component: String,
    score: f32,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct CandidateDecisionDto {
    provider: String,
    external_id: String,
    relation: RelationDto,
    season: Option<u16>,
    score: f32,
    breakdown: Vec<ScoreComponentDto>,
}

#[derive(Clone, Copy, Debug, Serialize, Eq, PartialEq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
enum DecisionKind {
    AutoMatch,
    NeedsReview,
    Reject,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct ReconcileItemResponse {
    anime_id: String,
    decision: DecisionKind,
    blocking_keys: Vec<String>,
    matched: Option<CandidateDecisionDto>,
    candidates: Vec<CandidateDecisionDto>,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct ReconcileBatchResponse {
    protocol_version: u32,
    thresholds: ThresholdsDto,
    results: Vec<ReconcileItemResponse>,
}

#[derive(Clone, Debug)]
struct AnimeMetadata {
    title: String,
    aliases: Vec<String>,
    year: Option<i32>,
    studios: Vec<String>,
    format: Option<String>,
    #[allow(dead_code)]
    episode_count: Option<u32>,
}

impl AnimeMetadata {
    fn all_titles(&self) -> Vec<&str> {
        let mut titles = Vec::with_capacity(1 + self.aliases.len());
        let primary = self.title.trim();
        if !primary.is_empty() {
            titles.push(primary);
        }
        for alias in &self.aliases {
            let trimmed = alias.trim();
            if !trimmed.is_empty() {
                titles.push(trimmed);
            }
        }
        titles
    }
}

#[derive(Clone, Debug)]
struct CandidateMeta {
    provider: String,
    external_id: String,
    relation: RelationDto,
    season: Option<u16>,
}

struct NoopResolver;

impl ConflictResolver<AnimeMetadata> for NoopResolver {
    type Canonical = ();

    fn merge(&self, _records: &[SourceRecord<AnimeMetadata>]) -> Self::Canonical {}
}

fn normalize_provider(raw: &str) -> String {
    raw.trim().to_ascii_uppercase()
}

fn normalize_format(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_uppercase)
}

fn title_blocking_keys(record: &AnimeMetadata) -> Vec<String> {
    let mut keys = BTreeSet::new();
    for raw in record.all_titles() {
        let normalized = normalize_anime_title(raw);
        if normalized.is_empty() {
            continue;
        }
        keys.insert(format!("t:{normalized}"));
        let tokens: Vec<&str> = normalized.split_whitespace().collect();
        let mut emitted_significant = false;
        for token in &tokens {
            if token.chars().count() >= 3 && !BLOCKING_STOPWORDS.contains(token) {
                keys.insert(format!("w:{token}"));
                emitted_significant = true;
            }
        }
        if !emitted_significant {
            for token in tokens {
                if !token.is_empty() {
                    keys.insert(format!("w:{token}"));
                }
            }
        }
    }
    keys.into_iter().collect()
}

fn year_blocking_keys(record: &AnimeMetadata) -> Vec<String> {
    record
        .year
        .map(|year| vec![format!("y:{year}")])
        .unwrap_or_default()
}

fn studio_blocking_keys(record: &AnimeMetadata) -> Vec<String> {
    record
        .studios
        .iter()
        .map(|studio| normalize_text(studio))
        .filter(|studio| !studio.is_empty())
        .map(|studio| format!("s:{studio}"))
        .collect()
}

fn best_title_similarity(left: &AnimeMetadata, right: &AnimeMetadata) -> Option<f32> {
    let left_titles = left.all_titles();
    let right_titles = right.all_titles();
    if left_titles.is_empty() || right_titles.is_empty() {
        return None;
    }
    let mut best: f32 = 0.0;
    for l in &left_titles {
        for r in &right_titles {
            let score = title_similarity(l, r);
            if score.is_finite() && (0.0..=1.0).contains(&score) && score > best {
                best = score;
            }
        }
    }
    Some(best)
}

fn best_studio_similarity(left: &AnimeMetadata, right: &AnimeMetadata) -> Option<f32> {
    let left_studios: Vec<&str> = left
        .studios
        .iter()
        .map(String::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .collect();
    let right_studios: Vec<&str> = right
        .studios
        .iter()
        .map(String::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .collect();
    if left_studios.is_empty() || right_studios.is_empty() {
        return None;
    }
    let mut best: f32 = 0.0;
    for l in &left_studios {
        for r in &right_studios {
            let score = jaro_winkler_similarity(l, r);
            if score.is_finite() && (0.0..=1.0).contains(&score) && score > best {
                best = score;
            }
        }
    }
    Some(best)
}

fn format_similarity(left: &AnimeMetadata, right: &AnimeMetadata) -> Option<f32> {
    let l = normalize_format(left.format.as_deref())?;
    let r = normalize_format(right.format.as_deref())?;
    Some(f32::from(l == r))
}

fn build_matcher() -> Result<WeightedMatcher<AnimeMetadata>, String> {
    WeightedMatcher::new()
        .add_component(
            "title",
            WEIGHT_TITLE,
            title_blocking_keys,
            best_title_similarity,
        )
        .and_then(|matcher| {
            matcher.add_component("year", WEIGHT_YEAR, year_blocking_keys, |left, right| {
                numeric_similarity(left.year, right.year, 1)
            })
        })
        .and_then(|matcher| {
            matcher.add_component(
                "studio",
                WEIGHT_STUDIO,
                studio_blocking_keys,
                best_studio_similarity,
            )
        })
        .and_then(|matcher| {
            matcher.add_component("format", WEIGHT_FORMAT, |_| Vec::new(), format_similarity)
        })
        .map_err(|err| format!("failed to configure matcher weights: {err}"))
}

fn parse_thresholds(dto: Option<&ThresholdsDto>) -> Result<(Thresholds, ThresholdsDto), String> {
    let config = dto.cloned().unwrap_or(ThresholdsDto {
        auto_match: DEFAULT_AUTO_MATCH,
        review: DEFAULT_REVIEW,
        min_gap: DEFAULT_MIN_GAP,
    });
    let thresholds = Thresholds::new(config.auto_match, config.review, config.min_gap)
        .map_err(|err| format!("invalid thresholds: {err}"))?;
    Ok((thresholds, config))
}

fn to_link_relation(relation: Option<RelationDto>, season: Option<u16>) -> LinkRelation {
    match relation.unwrap_or(RelationDto::Exact) {
        RelationDto::Exact => LinkRelation::Exact,
        RelationDto::PartOf => LinkRelation::PartOf {
            season: season.unwrap_or(1),
        },
    }
}

fn is_valid_score(score: f32) -> bool {
    score.is_finite() && (0.0..=1.0).contains(&score)
}

fn map_candidate_decision(
    candidate: &MatchCandidate,
    by_canonical: &HashMap<CanonicalId, CandidateMeta>,
    fallback_relation: Option<RelationDto>,
    fallback_season: Option<u16>,
) -> Result<CandidateDecisionDto, String> {
    if !is_valid_score(candidate.score.total) {
        return Err(format!(
            "candidate score out of [0, 1] bounds: {}",
            candidate.score.total
        ));
    }
    let meta = by_canonical.get(&candidate.canonical_id).ok_or_else(|| {
        format!(
            "unmapped canonical id {} in reconciler result",
            candidate.canonical_id.0
        )
    })?;
    let mut breakdown = Vec::with_capacity(candidate.score.breakdown.len());
    for (component, score) in &candidate.score.breakdown {
        if !is_valid_score(*score) {
            return Err(format!(
                "component '{component}' score out of [0, 1] bounds: {score}"
            ));
        }
        breakdown.push(ScoreComponentDto {
            component: component.clone(),
            score: *score,
        });
    }

    let (relation, season) = match (meta.relation, fallback_relation) {
        (RelationDto::PartOf, _) => (RelationDto::PartOf, meta.season.or(fallback_season)),
        (_, Some(RelationDto::PartOf)) => (RelationDto::PartOf, fallback_season.or(meta.season)),
        _ => (RelationDto::Exact, None),
    };

    Ok(CandidateDecisionDto {
        provider: meta.provider.clone(),
        external_id: meta.external_id.clone(),
        relation,
        season,
        score: candidate.score.total,
        breakdown,
    })
}

async fn reconcile_item(
    item: ReconcileItemRequest,
    thresholds: Thresholds,
) -> Result<ReconcileItemResponse, String> {
    if item.anime_id.trim().is_empty() {
        return Err("item.animeId must not be empty".to_owned());
    }

    let matcher = build_matcher()?;
    let incoming_payload = AnimeMetadata {
        title: item.title,
        aliases: item.aliases,
        year: item.year,
        studios: item.studios,
        format: item.format,
        episode_count: item.episode_count,
    };
    let blocking_keys = matcher.blocking_keys(&incoming_payload);

    let store = InMemoryStore::<AnimeMetadata>::new();
    let mut seen_external_keys = HashSet::<(String, String)>::new();
    let mut seeded_source_keys = HashSet::<SourceKey>::new();
    let mut candidate_by_canonical = HashMap::<CanonicalId, CandidateMeta>::new();

    for candidate in item.candidates {
        let provider = normalize_provider(&candidate.provider);
        let external_id = candidate.external_id.trim().to_owned();
        if provider.is_empty() || external_id.is_empty() {
            continue;
        }
        if !seen_external_keys.insert((provider.clone(), external_id.clone())) {
            continue;
        }

        let payload = AnimeMetadata {
            title: candidate.title,
            aliases: candidate.aliases,
            year: candidate.year,
            studios: candidate.studios,
            format: candidate.format,
            episode_count: candidate.episode_count,
        };
        let candidate_blocking_keys = matcher.blocking_keys(&payload);
        let relation_dto = candidate.relation.unwrap_or(RelationDto::Exact);
        let relation = to_link_relation(Some(relation_dto), candidate.season);
        let primary_key = SourceKey::new(provider.clone(), external_id.clone());
        let record = SourceRecord {
            key: primary_key.clone(),
            payload: payload.clone(),
            fetched_at: SystemTime::UNIX_EPOCH,
            known_links: Vec::new(),
        };

        let canonical_id = store
            .upsert_link(None, record, relation, candidate_blocking_keys)
            .await
            .map_err(|err| format!("failed to seed candidate {provider}:{external_id}: {err}"))?;
        seeded_source_keys.insert(primary_key);

        candidate_by_canonical.insert(
            canonical_id,
            CandidateMeta {
                provider: provider.clone(),
                external_id: external_id.clone(),
                relation: relation_dto,
                season: if relation_dto == RelationDto::PartOf {
                    Some(candidate.season.unwrap_or(1))
                } else {
                    None
                },
            },
        );

        // Attach cross-provider known links (e.g. AniList candidate carrying its MAL ID)
        // to the same temporary canonical entity so known-link lookups hit before scoring.
        for link in candidate.known_links {
            let link_provider = normalize_provider(&link.provider);
            let link_external_id = link.external_id.trim().to_owned();
            if link_provider.is_empty() || link_external_id.is_empty() {
                continue;
            }
            let link_key = SourceKey::new(link_provider, link_external_id);
            if !seeded_source_keys.insert(link_key.clone()) {
                continue;
            }
            let link_record = SourceRecord {
                key: link_key,
                payload: payload.clone(),
                fetched_at: SystemTime::UNIX_EPOCH,
                known_links: Vec::new(),
            };
            let _ = store
                .upsert_link(Some(canonical_id), link_record, relation, Vec::new())
                .await;
        }
    }

    if candidate_by_canonical.is_empty() {
        return Ok(ReconcileItemResponse {
            anime_id: item.anime_id,
            decision: DecisionKind::Reject,
            blocking_keys,
            matched: None,
            candidates: Vec::new(),
        });
    }

    let known_links = item
        .known_links
        .into_iter()
        .filter_map(|link| {
            let provider = normalize_provider(&link.provider);
            let external_id = link.external_id.trim().to_owned();
            if provider.is_empty() || external_id.is_empty() {
                None
            } else {
                Some(SourceKey::new(provider, external_id))
            }
        })
        .collect();

    let incoming_record = SourceRecord {
        key: SourceKey::new("LOCAL", item.anime_id.clone()),
        payload: incoming_payload,
        fetched_at: SystemTime::UNIX_EPOCH,
        known_links,
    };
    let incoming_relation = to_link_relation(item.relation, item.season);
    let reconciler = Reconciler::new(matcher, NoopResolver, store, thresholds);
    let result = reconciler
        .ingest(incoming_record, incoming_relation)
        .await
        .map_err(|err| format!("reconciler failed for anime {}: {err}", item.anime_id))?;

    match result.decision {
        MatchDecision::AutoMatch(candidate) => {
            let mapped = map_candidate_decision(
                &candidate,
                &candidate_by_canonical,
                item.relation,
                item.season,
            )?;
            Ok(ReconcileItemResponse {
                anime_id: item.anime_id,
                decision: DecisionKind::AutoMatch,
                blocking_keys,
                matched: Some(mapped.clone()),
                candidates: vec![mapped],
            })
        }
        MatchDecision::NeedsReview(candidates) => {
            let mut mapped = Vec::with_capacity(candidates.len());
            for candidate in &candidates {
                mapped.push(map_candidate_decision(
                    candidate,
                    &candidate_by_canonical,
                    item.relation,
                    item.season,
                )?);
            }
            Ok(ReconcileItemResponse {
                anime_id: item.anime_id,
                decision: DecisionKind::NeedsReview,
                blocking_keys,
                matched: None,
                candidates: mapped,
            })
        }
        MatchDecision::Reject(best_candidate) => {
            let mut mapped = Vec::new();
            if let Some(best) = best_candidate {
                mapped.push(map_candidate_decision(
                    &best,
                    &candidate_by_canonical,
                    item.relation,
                    item.season,
                )?);
            }
            Ok(ReconcileItemResponse {
                anime_id: item.anime_id,
                decision: DecisionKind::Reject,
                blocking_keys,
                matched: None,
                candidates: mapped,
            })
        }
    }
}

async fn process_batch(request: ReconcileBatchRequest) -> Result<ReconcileBatchResponse, String> {
    if request.protocol_version != PROTOCOL_VERSION {
        return Err(format!(
            "unsupported protocolVersion {}; expected {PROTOCOL_VERSION}",
            request.protocol_version
        ));
    }

    let (thresholds, thresholds_dto) = parse_thresholds(request.thresholds.as_ref())?;
    let mut results = Vec::with_capacity(request.items.len());
    for item in request.items {
        results.push(reconcile_item(item, thresholds).await?);
    }

    Ok(ReconcileBatchResponse {
        protocol_version: PROTOCOL_VERSION,
        thresholds: thresholds_dto,
        results,
    })
}

fn run_stdin_stdout() -> Result<(), String> {
    let mut input = String::new();
    io::stdin()
        .read_to_string(&mut input)
        .map_err(|err| format!("failed to read stdin: {err}"))?;
    if input.trim().is_empty() {
        return Err("empty JSON input".to_owned());
    }

    let request: ReconcileBatchRequest =
        serde_json::from_str(&input).map_err(|err| format!("invalid JSON request: {err}"))?;

    let runtime = tokio::runtime::Builder::new_current_thread()
        .build()
        .map_err(|err| format!("failed to start tokio runtime: {err}"))?;
    let response = runtime.block_on(process_batch(request))?;

    let encoded = serde_json::to_string(&response)
        .map_err(|err| format!("failed to serialize JSON response: {err}"))?;
    let mut stdout = io::stdout().lock();
    stdout
        .write_all(encoded.as_bytes())
        .and_then(|()| stdout.write_all(b"\n"))
        .and_then(|()| stdout.flush())
        .map_err(|err| format!("failed to write stdout: {err}"))
}

fn main() -> ExitCode {
    match run_stdin_stdout() {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            let _ = writeln!(io::stderr(), "[anime-reconciler] {err}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn candidate(provider: &str, external_id: &str, title: &str) -> CandidateDto {
        CandidateDto {
            provider: provider.to_owned(),
            external_id: external_id.to_owned(),
            relation: None,
            season: None,
            title: title.to_owned(),
            aliases: Vec::new(),
            year: None,
            studios: Vec::new(),
            format: None,
            episode_count: None,
            known_links: Vec::new(),
        }
    }

    fn item(anime_id: &str, title: &str, candidates: Vec<CandidateDto>) -> ReconcileItemRequest {
        ReconcileItemRequest {
            anime_id: anime_id.to_owned(),
            title: title.to_owned(),
            aliases: Vec::new(),
            year: None,
            studios: Vec::new(),
            format: None,
            episode_count: None,
            known_links: Vec::new(),
            relation: None,
            season: None,
            candidates,
        }
    }

    #[tokio::test]
    async fn known_link_matches_before_similarity_scoring() {
        let mut c = candidate("ANILIST", "151807", "Ore dake Level Up na Ken");
        c.known_links.push(SourceKeyDto {
            provider: "MAL".to_owned(),
            external_id: "52299".to_owned(),
        });
        let mut req_item = item("anime-1", "Completely Different Local Title", vec![c]);
        req_item.known_links.push(SourceKeyDto {
            provider: "MAL".to_owned(),
            external_id: "52299".to_owned(),
        });

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        assert_eq!(response.results.len(), 1);
        let first = &response.results[0];
        assert_eq!(first.anime_id, "anime-1");
        assert_eq!(first.decision, DecisionKind::AutoMatch);
        let matched = first.matched.as_ref().unwrap();
        assert_eq!(matched.provider, "ANILIST");
        assert_eq!(matched.external_id, "151807");
        assert_eq!(matched.score, 1.0);
        assert_eq!(matched.breakdown[0].component, "known_link");
    }

    #[tokio::test]
    async fn high_confidence_title_year_studio_format_auto_matches() {
        let mut c = candidate("ANILIST", "16498", "Attack on Titan");
        c.aliases = vec!["Shingeki no Kyojin".to_owned()];
        c.year = Some(2013);
        c.studios = vec!["Wit Studio".to_owned()];
        c.format = Some("TV".to_owned());

        let mut req_item = item("anime-aot", "Shingeki no Kyojin", vec![c]);
        req_item.year = Some(2013);
        req_item.studios = vec!["Wit Studio".to_owned()];
        req_item.format = Some("TV".to_owned());

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        let res = &response.results[0];
        assert_eq!(res.decision, DecisionKind::AutoMatch);
        let matched = res.matched.as_ref().unwrap();
        assert_eq!(matched.external_id, "16498");
        assert!(matched.score >= 0.95);
        assert_eq!(matched.breakdown.len(), 4);
    }

    #[tokio::test]
    async fn ambiguous_tie_routes_to_needs_review() {
        let mut c1 = candidate("ANILIST", "100", "Hunter x Hunter");
        c1.year = Some(1999);
        let mut c2 = candidate("ANILIST", "11061", "Hunter x Hunter");
        c2.year = Some(2011);

        let req_item = item("anime-hxh", "Hunter x Hunter", vec![c1, c2]);

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        let res = &response.results[0];
        assert_eq!(res.decision, DecisionKind::NeedsReview);
        assert!(res.matched.is_none());
        assert_eq!(res.candidates.len(), 2);
    }

    #[tokio::test]
    async fn low_similarity_candidate_is_rejected() {
        let mut c = candidate("ANILIST", "777", "Digimon Adventure");
        c.year = Some(1999);
        let mut req_item = item("anime-poke", "Pokemon", vec![c]);
        req_item.year = Some(1999);

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        assert_eq!(response.results[0].decision, DecisionKind::Reject);
        assert!(response.results[0].matched.is_none());
    }

    #[tokio::test]
    async fn empty_candidates_returns_reject() {
        let req_item = item("anime-empty", "Unknown Anime", Vec::new());

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        assert_eq!(response.results[0].decision, DecisionKind::Reject);
        assert!(response.results[0].candidates.is_empty());
    }

    #[tokio::test]
    async fn duplicate_external_ids_are_deduplicated_before_scoring() {
        let c1 = candidate("ANILIST", "154587", "Sousou no Frieren");
        let c2 = candidate("anilist", "154587", "Sousou no Frieren");

        let req_item = item("anime-frieren", "Sousou no Frieren", vec![c1, c2]);

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        let res = &response.results[0];
        assert_eq!(res.decision, DecisionKind::AutoMatch);
        assert_eq!(res.candidates.len(), 1);
    }

    #[tokio::test]
    async fn part_of_relation_preserves_season_number() {
        let mut c = candidate("TMDB", "1429", "Attack on Titan");
        c.year = Some(2013);
        let mut req_item = item("anime-aot", "Shingeki no Kyojin", vec![c]);
        req_item.relation = Some(RelationDto::PartOf);
        req_item.season = Some(2);

        let response = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: None,
            items: vec![req_item],
        })
        .await
        .unwrap();

        let matched = response.results[0].matched.as_ref().unwrap();
        assert_eq!(matched.relation, RelationDto::PartOf);
        assert_eq!(matched.season, Some(2));
    }

    #[tokio::test]
    async fn rejects_unknown_protocol_version_and_invalid_thresholds() {
        let err_version = process_batch(ReconcileBatchRequest {
            protocol_version: 99,
            thresholds: None,
            items: Vec::new(),
        })
        .await
        .unwrap_err();
        assert!(err_version.contains("unsupported protocolVersion"));

        let err_thresholds = process_batch(ReconcileBatchRequest {
            protocol_version: 1,
            thresholds: Some(ThresholdsDto {
                auto_match: 0.5,
                review: 0.9,
                min_gap: 0.1,
            }),
            items: Vec::new(),
        })
        .await
        .unwrap_err();
        assert!(err_thresholds.contains("invalid thresholds"));
    }
}
