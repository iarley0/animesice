use reqwest::{redirect::Policy, Client as HttpClient, StatusCode};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    env,
    net::{IpAddr, SocketAddr},
    process::Stdio,
    str::FromStr,
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::{
    io::AsyncWriteExt,
    process::Command,
    sync::{watch, Semaphore},
    task::JoinSet,
    time::{interval, sleep, timeout},
};
use tokio_postgres::{Client, NoTls};
use tokio_postgres_rustls::MakeRustlsConnect;
use url::Url;

const HEARTBEAT_FILE: &str = "/tmp/watchtower-worker.heartbeat";
const WORKER_LOCK_NAMESPACE: i32 = 991233;
const WORKER_LOCK_ID: i32 = 1;
const LEASE_VALID_FOR_SECONDS: i64 = 90;
const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const RUST_PAGE_HOSTS: &[&str] = &[
    "meusanimes.blog",
    "meusdoramas.club",
    "animesonline.cloud",
    "animesonlinecc.to",
    "animesdigital.org",
];

const DEFAULT_RUST_CONCURRENCY: usize = 6;

#[derive(Debug)]
struct Job {
    id: String,
    job_type: String,
    locked_by: String,
    payload: Value,
    attempts: i32,
    max_attempts: i32,
}

#[derive(Debug, Clone)]
struct Candidate {
    source_id: String,
    page_url: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScrapeResult {
    videos: Vec<String>,
    #[serde(default)]
    player_tokens: Vec<String>,
}

enum ScrapeOutcome {
    Videos(Vec<String>),
    BrowserRequired,
}

#[derive(Debug)]
struct Episode {
    id: String,
    audio: String,
    video_url: Option<String>,
    video_broken: bool,
}

fn log_event(event: &str, fields: Value) {
    println!("{}", json!({"event": event, "fields": fields}));
}

fn env_bool(name: &str) -> bool {
    env::var(name)
        .map(|value| value.eq_ignore_ascii_case("true") || value == "1")
        .unwrap_or(false)
}

fn env_concurrency(name: &str, fallback: usize) -> usize {
    env::var(name)
        .ok()
        .and_then(|value| value.trim().parse::<usize>().ok())
        .filter(|value| *value > 0)
        .unwrap_or(fallback)
}

fn db_uses_tls(database_url: &str) -> bool {
    let Ok(url) = Url::parse(database_url) else {
        return true;
    };
    if let Some(mode) = url
        .query_pairs()
        .find(|(key, _)| key.eq_ignore_ascii_case("sslmode"))
        .map(|(_, value)| value.to_ascii_lowercase())
    {
        return mode != "disable";
    }
    !matches!(
        url.host_str(),
        Some("localhost" | "127.0.0.1" | "::1" | "db" | "postgres")
    )
}

async fn connect_unlocked(
    database_url: &str,
) -> Result<Client, Box<dyn std::error::Error + Send + Sync>> {
    let mut connection_url = Url::parse(database_url)?;
    connection_url.set_query(None);
    connection_url.set_fragment(None);
    let config = tokio_postgres::Config::from_str(connection_url.as_str())?;
    let client = if db_uses_tls(database_url) {
        let mut roots = rustls::RootCertStore::empty();
        roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
        let tls = rustls::ClientConfig::builder_with_provider(std::sync::Arc::new(
            rustls::crypto::aws_lc_rs::default_provider(),
        ))
        .with_safe_default_protocol_versions()?
        .with_root_certificates(roots)
        .with_no_client_auth();
        let (client, connection) = config.connect(MakeRustlsConnect::new(tls)).await?;
        tokio::spawn(async move {
            if connection.await.is_err() {
                eprintln!("{{\"event\":\"postgres_connection_closed\"}}");
            }
        });
        client
    } else {
        let (client, connection) = config.connect(NoTls).await?;
        tokio::spawn(async move {
            if connection.await.is_err() {
                eprintln!("{{\"event\":\"postgres_connection_closed\"}}");
            }
        });
        client
    };
    Ok(client)
}

async fn connect(database_url: &str) -> Result<Client, Box<dyn std::error::Error + Send + Sync>> {
    let client = connect_unlocked(database_url).await?;
    let lock_acquired: bool = client
        .query_one(
            "SELECT pg_try_advisory_lock($1, $2)",
            &[&WORKER_LOCK_NAMESPACE, &WORKER_LOCK_ID],
        )
        .await?
        .get(0);
    if !lock_acquired {
        return Err("outro worker Rust mantém o lock exclusivo".into());
    }
    Ok(client)
}

fn worker_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("rust:{}:{nanos}", std::process::id())
}

async fn claim(client: &Client) -> Result<Option<Job>, tokio_postgres::Error> {
    let locked_by = worker_id();
    let row = client
        .query_opt(
            r#"
            UPDATE "WatchtowerJob" AS job
            SET "status" = 'RUNNING', "lockedBy" = $1,
                "lockedAt" = NOW(), "updatedAt" = NOW()
            WHERE job."id" = (
                SELECT candidate."id"
                FROM "WatchtowerJob" AS candidate
                WHERE candidate."status" = 'PENDING'
                  AND candidate."nextRunAt" <= NOW()
                  AND candidate."type" IN ('REPAIR_EPISODE', 'EXTRACT_EPISODE')
                  AND candidate."payload"->>'rustEligible' = 'true'
                ORDER BY candidate."priority" ASC, candidate."nextRunAt" ASC,
                         candidate."createdAt" ASC
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            )
            RETURNING job."id", job."type", job."payload", job."attempts", job."maxAttempts"
            "#,
            &[&locked_by],
        )
        .await?;

    Ok(row.map(|row| Job {
        id: row.get("id"),
        job_type: row.get("type"),
        locked_by,
        payload: row.get("payload"),
        attempts: row.get("attempts"),
        max_attempts: row.get("maxAttempts"),
    }))
}

async fn heartbeat(database_url: String, job_id: String, locked_by: String) {
    let Ok(client) = connect_unlocked(&database_url).await else {
        return;
    };
    let mut timer = interval(Duration::from_secs(20));
    loop {
        timer.tick().await;
        match client
            .execute(
                r#"UPDATE "WatchtowerJob" SET "lockedAt" = NOW(), "updatedAt" = NOW()
                   WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'"#,
                &[&job_id, &locked_by],
            )
            .await
        {
            Ok(1) => {}
            _ => {
                return;
            }
        }
    }
}

fn rust_source_host(url: &str) -> bool {
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    parsed.scheme() == "https"
        && parsed.host_str().is_some_and(|host| {
            RUST_PAGE_HOSTS
                .iter()
                .any(|allowed| host == *allowed || host.ends_with(&format!(".{allowed}")))
        })
}

fn source_id_from_url(url: &str) -> Option<&'static str> {
    let parsed = Url::parse(url).ok()?;
    let host = parsed.host_str()?.to_ascii_lowercase();
    if host == "meusanimes.blog" || host.ends_with(".meusdoramas.club") {
        Some("meusanimes")
    } else if host == "animesonline.cloud" || host == "animesonlinecc.to" {
        Some("animesonline")
    } else if host == "animesdigital.org" {
        Some("animesdigital")
    } else {
        None
    }
}

fn source_matches_host(source_id: &str, url: &str) -> bool {
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    match (source_id, parsed.host_str().unwrap_or_default()) {
        ("meusanimes", "meusanimes.blog") => true,
        ("meusanimes", host) if host.ends_with(".meusdoramas.club") => true,
        ("animesonline", "animesonline.cloud") => true,
        ("animesonline", "animesonlinecc.to") => true,
        ("animesdigital", "animesdigital.org") => true,
        _ => false,
    }
}

const MAX_BARE_SEASON: i32 = 20;
const MAX_EXPLICIT_SEASON: i32 = 50;

fn parse_ascii_i32(value: &str) -> Option<i32> {
    if value.is_empty() || !value.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    value.parse::<i32>().ok()
}

fn percent_decode_path(path: &str) -> String {
    let bytes = path.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return path.to_owned();
            }
            let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) else {
                return path.to_owned();
            };
            let Ok(decoded) = u8::from_str_radix(hex, 16) else {
                return path.to_owned();
            };
            out.push(decoded);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).unwrap_or_else(|_| path.to_owned())
}

fn episode_path(url: &str) -> String {
    let raw_path = Url::parse(url)
        .map(|parsed| parsed.path().to_owned())
        .unwrap_or_else(|_| url.split(['?', '#']).next().unwrap_or_default().to_owned());
    percent_decode_path(&raw_path)
        .trim_end_matches('/')
        .to_ascii_lowercase()
}

fn extract_episodio_coordinates(path: &str) -> Vec<i32> {
    let bytes = path.as_bytes();
    let mut coords = Vec::new();
    let mut offset = 0;
    let needle = "episodio-";
    while let Some(rel) = path[offset..].find(needle) {
        let start = offset + rel;
        let valid_before = start == 0 || matches!(bytes[start - 1], b'-' | b'_' | b'/');
        let digits_start = start + needle.len();
        let mut digits_end = digits_start;
        while digits_end < bytes.len() && bytes[digits_end].is_ascii_digit() {
            digits_end += 1;
        }
        let valid_after =
            digits_end == bytes.len() || matches!(bytes[digits_end], b'-' | b'_' | b'/' | b'.');
        if valid_before && digits_end > digits_start && valid_after {
            if let Some(num) = parse_ascii_i32(&path[digits_start..digits_end]) {
                coords.push(num);
            }
        }
        offset = start + 1;
    }
    coords
}

fn strip_episodio_suffix(slug: &str) -> &str {
    let bytes = slug.as_bytes();
    let mut offset = 0;
    let needle = "episodio-";
    while let Some(rel) = slug[offset..].find(needle) {
        let start = offset + rel;
        let before_len = if start == 0 {
            Some(0)
        } else if matches!(bytes[start - 1], b'-' | b'_') {
            Some(start - 1)
        } else {
            None
        };
        let digits_start = start + needle.len();
        let mut digits_end = digits_start;
        while digits_end < bytes.len() && bytes[digits_end].is_ascii_digit() {
            digits_end += 1;
        }
        let valid_after =
            digits_end == bytes.len() || matches!(bytes[digits_end], b'-' | b'_' | b'.');
        if let Some(cut) = before_len {
            if digits_end > digits_start && valid_after {
                return &slug[..cut];
            }
        }
        offset = start + 1;
    }
    slug
}

fn parse_x_coordinate(slug: &str) -> Option<(&str, i32, i32)> {
    let (stem, coords) = slug.rsplit_once('-')?;
    let (season_str, ep_str) = coords.split_once('x')?;
    let season = parse_ascii_i32(season_str)?;
    let episode = parse_ascii_i32(ep_str)?;
    if !(1..=MAX_EXPLICIT_SEASON).contains(&season) {
        return None;
    }
    Some((stem, season, episode))
}

fn strip_trailing_modifiers(mut slug: &str) -> &str {
    loop {
        if let Some(rest) = slug
            .strip_suffix("-dublado")
            .or_else(|| slug.strip_suffix("-legendado"))
        {
            slug = rest;
            continue;
        }
        let mut stripped = None;
        for tag in ["-part-", "-cour-", "-parte-"] {
            if let Some((prefix, digits)) = slug.rsplit_once(tag) {
                if parse_ascii_i32(digits).is_some() {
                    stripped = Some(prefix);
                    break;
                }
            }
        }
        if let Some(prefix) = stripped {
            slug = prefix;
            continue;
        }
        break;
    }
    slug
}

fn ordinal_season(value: &str) -> Option<i32> {
    ["st", "nd", "rd", "th"].iter().find_map(|suffix| {
        value
            .strip_suffix(suffix)
            .and_then(parse_ascii_i32)
            .filter(|number| (1..=MAX_EXPLICIT_SEASON).contains(number))
    })
}

fn explicit_season(slug: &str) -> Option<i32> {
    let cleaned = strip_trailing_modifiers(slug);
    let season_head = if cleaned.ends_with("-season") {
        Some(cleaned)
    } else if let Some((head, tail)) = cleaned.rsplit_once('-') {
        (parse_ascii_i32(tail).is_some() && head.ends_with("-season")).then_some(head)
    } else {
        None
    };

    if let Some(head) = season_head {
        if let Some(without_season) = head.strip_suffix("-season") {
            if let Some((_, token)) = without_season.rsplit_once('-') {
                if let Some(value) = ordinal_season(token) {
                    return Some(value);
                }
                if let Some(value) =
                    parse_ascii_i32(token).filter(|n| (1..=MAX_EXPLICIT_SEASON).contains(n))
                {
                    return Some(value);
                }
            }
        }
    }

    if let Some((_, after)) = cleaned.rsplit_once("-season-") {
        let season_digits = if parse_ascii_i32(after).is_some() {
            Some(after)
        } else if let Some((first, second)) = after.split_once('-') {
            (parse_ascii_i32(first).is_some() && parse_ascii_i32(second).is_some()).then_some(first)
        } else {
            None
        };
        if let Some(value) = season_digits
            .and_then(parse_ascii_i32)
            .filter(|n| (1..=MAX_EXPLICIT_SEASON).contains(n))
        {
            return Some(value);
        }
    }

    None
}

fn bare_season(slug: &str, min_season: i32) -> Option<i32> {
    let cleaned = strip_trailing_modifiers(slug);
    let (_, suffix) = cleaned.rsplit_once('-')?;
    let value = parse_ascii_i32(suffix)?;
    (min_season..=MAX_BARE_SEASON)
        .contains(&value)
        .then_some(value)
}

fn franchise_season(slug: &str) -> Option<i32> {
    let lower = slug.to_ascii_lowercase();
    if let Some(explicit) = explicit_season(&lower).filter(|n| *n > 1) {
        return Some(explicit);
    }
    bare_season(&lower, 2)
}

fn source_season(
    slug: &str,
    has_episode_marker: bool,
    x_coordinate: Option<(&str, i32, i32)>,
) -> Option<i32> {
    if let Some((stem, x_season, _)) = x_coordinate {
        if x_season == 1 {
            if let Some(stem_season) = explicit_season(stem).or_else(|| bare_season(stem, 2)) {
                return Some(stem_season);
            }
        }
        return Some(x_season);
    }

    if !has_episode_marker {
        return None;
    }
    let pre_episode = strip_episodio_suffix(slug);
    if let Some(explicit) = explicit_season(pre_episode) {
        return Some(explicit);
    }

    let bare = bare_season(pre_episode, 1);
    if bare == Some(1) {
        let cleaned = strip_trailing_modifiers(pre_episode);
        let inner_stem = cleaned.strip_suffix("-1").unwrap_or(cleaned);
        if let Some(inner_season) =
            explicit_season(inner_stem).or_else(|| bare_season(inner_stem, 2))
        {
            return Some(inner_season);
        }
    }
    bare
}

fn episode_url_identity_conflict(
    url: &str,
    anime_slug: &str,
    episode_number: i32,
    season: Option<i32>,
) -> Option<&'static str> {
    let path = episode_path(url);
    let episode_coordinates = extract_episodio_coordinates(&path);
    let slug = path.rsplit('/').next().unwrap_or_default();
    let x_coordinate = parse_x_coordinate(slug);

    if episode_coordinates
        .iter()
        .any(|coord| *coord != episode_number)
        || x_coordinate.is_some_and(|(_, _, ep)| ep != episode_number)
    {
        return Some("episode");
    }

    let expected_season = franchise_season(anime_slug).or_else(|| season.filter(|s| *s > 1));
    let found_season = source_season(slug, !episode_coordinates.is_empty(), x_coordinate);
    if expected_season.is_some() && found_season.is_some() && expected_season != found_season {
        Some("season")
    } else {
        None
    }
}

fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => {
            let octets = ip.octets();
            !(ip.is_private()
                || ip.is_loopback()
                || ip.is_link_local()
                || ip.is_broadcast()
                || ip.is_unspecified()
                || ip.is_multicast()
                || octets[0] == 0
                || (octets[0] == 100 && (64..=127).contains(&octets[1]))
                || (octets[0] == 192 && octets[1] == 0)
                || (octets[0] == 192 && octets[1] == 0 && octets[2] == 2)
                || (octets[0] == 198 && (octets[1] == 18 || octets[1] == 19))
                || (octets[0] == 198 && octets[1] == 51 && octets[2] == 100)
                || (octets[0] == 203 && octets[1] == 0 && octets[2] == 113)
                || octets[0] >= 240)
        }
        IpAddr::V6(ip) => {
            if let Some(mapped) = ip.to_ipv4_mapped() {
                return is_public_ip(IpAddr::V4(mapped));
            }
            let first = ip.segments()[0];
            (first & 0xe000) == 0x2000
                && !ip.is_loopback()
                && !ip.is_unspecified()
                && !ip.is_multicast()
                && !ip.is_unique_local()
                && !ip.is_unicast_link_local()
        }
    }
}

fn media_host_allowed(url: &str) -> bool {
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let allowed = env::var("EMBED_ALLOWED_HOSTS").unwrap_or_default();
    allowed
        .split([',', ' ', '\n', '\t'])
        .filter(|entry| !entry.is_empty())
        .any(|entry| {
            if let Some(suffix) = entry.strip_prefix("*.") {
                host == suffix || host.ends_with(&format!(".{suffix}"))
            } else {
                host.eq_ignore_ascii_case(entry)
            }
        })
}

async fn media_is_live(url: &str) -> Option<bool> {
    if !media_host_allowed(url) {
        return None;
    }
    let parsed = Url::parse(url).ok()?;
    let host = parsed.host_str()?;
    let port = parsed.port_or_known_default()?;
    let resolved = tokio::net::lookup_host((host, port)).await.ok()?;
    let addresses: Vec<SocketAddr> = resolved.collect();
    if addresses.is_empty() || addresses.iter().any(|address| !is_public_ip(address.ip())) {
        return None;
    }
    let address = *addresses.first()?;
    let http = HttpClient::builder()
        .timeout(Duration::from_secs(8))
        .redirect(Policy::none())
        .resolve(host, address)
        .build()
        .ok()?;
    let response = match http.get(url).header("Range", "bytes=0-0").send().await {
        Ok(response) => response,
        Err(_) => return None,
    };
    let status = response.status();
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_ascii_lowercase();
    let media_type = content_type.starts_with("video/")
        || content_type.contains("mpegurl")
        || (content_type.contains("octet-stream")
            && (parsed.path().ends_with(".mp4") || parsed.path().ends_with(".m3u8")));
    match status {
        StatusCode::PARTIAL_CONTENT if media_type => Some(true),
        StatusCode::OK if media_type => Some(true),
        StatusCode::NOT_FOUND | StatusCode::GONE => Some(false),
        _ => None,
    }
}

async fn fetch_episode(
    client: &Client,
    job: &Job,
) -> Result<Option<Episode>, tokio_postgres::Error> {
    let anime_id = job
        .payload
        .get("animeId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let number = job
        .payload
        .get("episodeNumber")
        .and_then(Value::as_i64)
        .unwrap_or_default() as i32;
    let season = job
        .payload
        .get("season")
        .and_then(Value::as_i64)
        .unwrap_or(1) as i32;
    let row = client
        .query_opt(
            r#"
            SELECT e."id", a."audio"::text AS "audio",
                   e."videoUrl", e."videoBroken"
            FROM "Episode" e JOIN "Anime" a ON a."id" = e."animeId"
            WHERE e."animeId" = $1 AND e."season" = $2 AND e."number" = $3
            "#,
            &[&anime_id, &season, &number],
        )
        .await?;
    Ok(row.map(|row| Episode {
        id: row.get("id"),
        audio: row.get("audio"),
        video_url: row.get("videoUrl"),
        video_broken: row.get("videoBroken"),
    }))
}

async fn candidates(
    client: &Client,
    job: &Job,
    episode: &Episode,
) -> Result<Vec<Candidate>, tokio_postgres::Error> {
    let anime_id = job
        .payload
        .get("animeId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let number = job
        .payload
        .get("episodeNumber")
        .and_then(Value::as_i64)
        .unwrap_or_default() as i32;
    let season = job
        .payload
        .get("season")
        .and_then(Value::as_i64)
        .unwrap_or(1) as i32;
    let expected_season = job
        .payload
        .get("season")
        .and_then(Value::as_i64)
        .map(|season| season as i32);
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let rows = client
        .query(
            r#"
            SELECT source."sourceId", source."pageUrl", anime."slug" AS "animeSlug"
            FROM "EpisodeSource" source
            JOIN "Episode" episode ON episode."id" = source."episodeId"
            JOIN "Anime" anime ON anime."id" = episode."animeId"
            WHERE episode."animeId" = $1 AND episode."season" = $2 AND episode."number" = $3
              AND source."audio" = anime."audio"
              AND source."verifiedAt" IS NOT NULL
            ORDER BY source."verifiedAt" DESC NULLS LAST, source."updatedAt" DESC
            "#,
            &[&anime_id, &season, &number],
        )
        .await?;
    let mut saw_supported_mapping = false;
    for row in rows {
        let source_id: String = row.get("sourceId");
        let page_url: String = row.get("pageUrl");
        let anime_slug: String = row.get("animeSlug");
        if rust_source_host(&page_url) && source_matches_host(&source_id, &page_url) {
            saw_supported_mapping = true;
            if let Some(conflict) =
                episode_url_identity_conflict(&page_url, &anime_slug, number, expected_season)
            {
                log_event(
                    "repair_source_identity_conflict",
                    json!({
                        "jobId": job.id,
                        "sourceId": source_id,
                        "animeSlug": anime_slug,
                        "episodeNumber": number,
                        "season": expected_season,
                        "conflict": conflict,
                    }),
                );
                continue;
            }
            if seen.insert(page_url.clone()) {
                out.push(Candidate {
                    source_id,
                    page_url,
                });
            }
        }
    }
    let _ = (episode, saw_supported_mapping);
    Ok(out)
}

async fn scrape_candidate(candidate: &Candidate) -> Result<ScrapeOutcome, ()> {
    let binary = env::var("WT_SCRAPER_BIN").unwrap_or_else(|_| "animefire-scraper".to_owned());
    let mut child = Command::new(binary)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| ())?;
    let input = json!({"episodeUrl": candidate.page_url, "ua": USER_AGENT});
    if child
        .stdin
        .as_mut()
        .ok_or(())?
        .write_all(input.to_string().as_bytes())
        .await
        .is_err()
    {
        let _ = child.kill().await;
        return Err(());
    }
    let output = timeout(Duration::from_secs(65), child.wait_with_output())
        .await
        .map_err(|_| ())?
        .map_err(|_| ())?;
    if !output.status.success() || output.stdout.len() > 5 * 1024 * 1024 {
        return Err(());
    }
    let parsed: ScrapeResult = serde_json::from_slice(&output.stdout).map_err(|_| ())?;
    let mut urls = parsed.videos;
    // Blogger tokens need a browser-bound IP and the Node Playwright resolver.
    // Keep this mapped episode for the legacy browser adapter instead.
    if urls.is_empty() && !parsed.player_tokens.is_empty() {
        return Ok(ScrapeOutcome::BrowserRequired);
    }
    urls.truncate(4);
    Ok(ScrapeOutcome::Videos(urls))
}

async fn enqueue_scan_and_complete(
    client: &mut Client,
    job: &Job,
) -> Result<(), tokio_postgres::Error> {
    let anime_id = job
        .payload
        .get("animeId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let tx = client.transaction().await?;
    let owned = tx
        .query_opt(
            r#"SELECT "id" FROM "WatchtowerJob"
               WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'
                 AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second') FOR UPDATE"#,
            &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
        )
        .await?;
    if owned.is_none() {
        tx.rollback().await?;
        return Ok(());
    }
    let anime = tx
        .query_opt(
            r#"SELECT "slug" FROM "Anime" WHERE "id" = $1"#,
            &[&anime_id],
        )
        .await?;
    if let Some(anime) = anime {
        let slug: String = anime.get("slug");
        let payload = json!({"animeId": anime_id, "slug": slug});
        tx.execute(
            r#"
            INSERT INTO "WatchtowerJob"
                ("id", "type", "dedupeKey", "payload", "priority", "maxAttempts", "nextRunAt", "createdAt", "updatedAt")
            VALUES (gen_random_uuid()::text, 'SCAN_CATALOG', $1, $2, 75, 8, NOW(), NOW(), NOW())
            ON CONFLICT ("type", "dedupeKey") DO UPDATE SET
                "payload" = EXCLUDED."payload",
                "priority" = LEAST("WatchtowerJob"."priority", EXCLUDED."priority"),
                "status" = CASE WHEN "WatchtowerJob"."status" IN ('DONE', 'DEAD') THEN 'PENDING' ELSE "WatchtowerJob"."status" END,
                "attempts" = CASE WHEN "WatchtowerJob"."status" IN ('DONE', 'DEAD') THEN 0 ELSE "WatchtowerJob"."attempts" END,
                "nextRunAt" = CASE WHEN "WatchtowerJob"."status" IN ('DONE', 'DEAD') THEN NOW() ELSE "WatchtowerJob"."nextRunAt" END,
                "updatedAt" = NOW()
            "#,
            &[&format!("scan-catalog:{anime_id}"), &payload],
        )
        .await?;
    }
    tx.execute(
        r#"UPDATE "WatchtowerJob" SET "status" = 'DONE', "lockedBy" = NULL,
           "lockedAt" = NULL, "lastError" = NULL, "updatedAt" = NOW()
           WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'
             AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second')"#,
        &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
    )
    .await?;
    tx.commit().await
}

async fn finish_healthy(
    client: &mut Client,
    job: &Job,
    episode: &Episode,
) -> Result<(), tokio_postgres::Error> {
    let tx = client.transaction().await?;
    let owned = tx
        .query_opt(
            r#"SELECT "id" FROM "WatchtowerJob"
               WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'
                 AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second') FOR UPDATE"#,
            &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
        )
        .await?;
    if owned.is_none() {
        tx.rollback().await?;
        return Ok(());
    }
    tx.execute(
        r#"UPDATE "Episode" SET "videoBroken" = false, "videoCheckedAt" = NOW(), "repairQueuedAt" = NULL, "updatedAt" = NOW() WHERE "id" = $1"#,
        &[&episode.id],
    ).await?;
    tx.execute(
        r#"UPDATE "WatchtowerJob" SET "status" = 'DONE', "lockedBy" = NULL,
           "lockedAt" = NULL, "lastError" = NULL, "updatedAt" = NOW()
           WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'"#,
        &[&job.id, &job.locked_by],
    )
    .await?;
    tx.commit().await
}

async fn publish_repair(
    client: &mut Client,
    job: &Job,
    episode: &Episode,
    candidate: &Candidate,
    video_url: &str,
) -> Result<(), tokio_postgres::Error> {
    let anime_id = job
        .payload
        .get("animeId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let number = job
        .payload
        .get("episodeNumber")
        .and_then(Value::as_i64)
        .unwrap_or_default() as i32;
    let season = job
        .payload
        .get("season")
        .and_then(Value::as_i64)
        .unwrap_or(1) as i32;
    let tx = client.transaction().await?;
    let owned = tx.query_opt(
        r#"SELECT "id" FROM "WatchtowerJob" WHERE "id" = $1 AND "lockedBy" = $2
           AND "status" = 'RUNNING' AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second') FOR UPDATE"#,
        &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
    ).await?;
    if owned.is_none() {
        tx.rollback().await?;
        return Ok(());
    }
    let updated = tx
        .execute(
            r#"UPDATE "Episode" SET "videoUrl" = $1, "embedUrl" = $2, "sourceId" = $3,
           "videoBroken" = false, "videoCheckedAt" = NOW(), "repairQueuedAt" = NULL,
           "dateModified" = NOW(), "updatedAt" = NOW()
           WHERE "id" = $4 AND "animeId" = $5 AND "season" = $6 AND "number" = $7
             AND "videoUrl" IS NOT DISTINCT FROM $8"#,
            &[
                &video_url,
                &candidate.page_url,
                &candidate.source_id,
                &episode.id,
                &anime_id,
                &season,
                &number,
                &episode.video_url,
            ],
        )
        .await?;
    if updated == 0 {
        let current = tx
            .query_opt(
                r#"SELECT "videoUrl", "videoBroken" FROM "Episode" WHERE "id" = $1 FOR UPDATE"#,
                &[&episode.id],
            )
            .await?;
        if current.as_ref().is_some_and(|row| {
            row.get::<_, Option<String>>("videoUrl").is_some() && !row.get::<_, bool>("videoBroken")
        }) {
            tx.execute(
                r#"UPDATE "WatchtowerJob" SET "status" = 'DONE', "lockedBy" = NULL,
                   "lockedAt" = NULL, "lastError" = NULL, "updatedAt" = NOW()
                   WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'"#,
                &[&job.id, &job.locked_by],
            )
            .await?;
            return tx.commit().await;
        }
        tx.rollback().await?;
        return Ok(());
    }
    tx.execute(
        r#"INSERT INTO "EpisodeSource" ("id", "episodeId", "sourceId", "pageUrl", "audio", "verifiedAt", "createdAt", "updatedAt")
           VALUES (gen_random_uuid()::text, $1, $2, $3, $4::"AudioType", NOW(), NOW(), NOW())
           ON CONFLICT ("episodeId", "sourceId") DO UPDATE SET
             "pageUrl" = EXCLUDED."pageUrl", "audio" = EXCLUDED."audio",
             "verifiedAt" = NOW(), "lastError" = NULL, "updatedAt" = NOW()"#,
        &[&episode.id, &candidate.source_id, &candidate.page_url, &episode.audio],
    ).await?;
    tx.execute(
        r#"UPDATE "WatchtowerJob" SET "status" = 'DONE', "lockedBy" = NULL, "lockedAt" = NULL,
           "lastError" = NULL, "updatedAt" = NOW() WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'"#,
        &[&job.id, &job.locked_by],
    ).await?;
    tx.commit().await
}

async fn release_for_retry(client: &Client, job: &Job) -> Result<(), tokio_postgres::Error> {
    client
        .execute(
            r#"UPDATE "WatchtowerJob" SET
             "status" = 'PENDING', "nextRunAt" = NOW(), "lockedBy" = NULL, "lockedAt" = NULL,
             "lastError" = 'rust_shutdown_interrupted', "updatedAt" = NOW()
           WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'
             AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second')"#,
            &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
        )
        .await?;
    Ok(())
}

async fn handoff_browser_required(
    client: &Client,
    job: &Job,
    candidate: &Candidate,
) -> Result<(), tokio_postgres::Error> {
    let fallback = json!({
        "rustFallbackAt": SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs(),
        "rustFallbackReason": "browser_required",
        "rustFallbackUrl": candidate.page_url,
        "rustFallbackSourceId": candidate.source_id,
    });
    client
        .execute(
            r#"UPDATE "WatchtowerJob" SET
                 "payload" = jsonb_set("payload", '{rustEligible}', 'false'::jsonb, true) || $4,
                 "status" = 'PENDING', "nextRunAt" = NOW(), "lockedBy" = NULL,
                 "lockedAt" = NULL, "lastError" = 'rust_browser_required', "updatedAt" = NOW()
               WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'
                 AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second')"#,
            &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS, &fallback],
        )
        .await?;
    Ok(())
}

async fn handoff_no_valid_mapping(client: &Client, job: &Job) -> Result<(), tokio_postgres::Error> {
    let fallback = json!({
        "rustFallbackAt": SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs(),
        "rustFallbackReason": "no_verified_supported_episode_mapping",
    });
    client
        .execute(
            r#"UPDATE "WatchtowerJob" SET
                 "payload" = jsonb_set("payload", '{rustEligible}', 'false'::jsonb, true) || $4,
                 "status" = 'PENDING', "nextRunAt" = NOW(), "lockedBy" = NULL,
                 "lockedAt" = NULL, "lastError" = 'rust_no_verified_supported_episode_mapping',
                 "updatedAt" = NOW()
               WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'
                 AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second')"#,
            &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS, &fallback],
        )
        .await?;
    Ok(())
}

async fn extract_candidates(
    client: &Client,
    job: &Job,
    episode: Option<&Episode>,
) -> Result<Vec<Candidate>, tokio_postgres::Error> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let anime_slug = job
        .payload
        .get("slug")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let number = job
        .payload
        .get("episodeNumber")
        .and_then(Value::as_i64)
        .unwrap_or_default() as i32;
    let expected_season = job
        .payload
        .get("season")
        .and_then(Value::as_i64)
        .map(|s| s as i32);

    if let Some(page_url) = job.payload.get("episodeUrl").and_then(Value::as_str) {
        if rust_source_host(page_url) {
            if let Some(source_id) = source_id_from_url(page_url) {
                if episode_url_identity_conflict(page_url, anime_slug, number, expected_season)
                    .is_none()
                    && seen.insert(page_url.to_owned())
                {
                    out.push(Candidate {
                        source_id: source_id.to_owned(),
                        page_url: page_url.to_owned(),
                    });
                }
            }
        }
    }

    if let Some(ep) = episode {
        for cand in candidates(client, job, ep).await? {
            if seen.insert(cand.page_url.clone()) {
                out.push(cand);
            }
        }
    }
    Ok(out)
}

async fn publish_extract(
    client: &mut Client,
    job: &Job,
    candidate: &Candidate,
    video_url: &str,
) -> Result<(), tokio_postgres::Error> {
    let anime_id = job
        .payload
        .get("animeId")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let number = job
        .payload
        .get("episodeNumber")
        .and_then(Value::as_i64)
        .unwrap_or_default() as i32;
    let season = job
        .payload
        .get("season")
        .and_then(Value::as_i64)
        .unwrap_or(1) as i32;
    let tx = client.transaction().await?;
    let owned = tx
        .query_opt(
            r#"SELECT "id" FROM "WatchtowerJob" WHERE "id" = $1 AND "lockedBy" = $2
               AND "status" = 'RUNNING' AND "lockedAt" > NOW() - ($3 * INTERVAL '1 second') FOR UPDATE"#,
            &[&job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
        )
        .await?;
    if owned.is_none() {
        tx.rollback().await?;
        return Ok(());
    }
    let anime_row = tx
        .query_opt(
            r#"SELECT "audio"::text AS "audio" FROM "Anime" WHERE "id" = $1"#,
            &[&anime_id],
        )
        .await?;
    let Some(anime_row) = anime_row else {
        tx.execute(
            r#"UPDATE "WatchtowerJob" SET "status" = 'DONE', "lockedBy" = NULL, "lockedAt" = NULL,
               "lastError" = NULL, "updatedAt" = NOW() WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'"#,
            &[&job.id, &job.locked_by],
        )
        .await?;
        return tx.commit().await;
    };
    let audio: String = anime_row.get("audio");
    let ep_row = tx
        .query_one(
            r#"
            INSERT INTO "Episode" ("id", "animeId", "season", "number", "videoUrl", "embedUrl", "sourceId",
                "videoBroken", "videoCheckedAt", "repairQueuedAt", "dateModified", "createdAt", "updatedAt")
            VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, false, NOW(), NULL, NOW(), NOW(), NOW())
            ON CONFLICT ("animeId", "season", "number") DO UPDATE SET
                "videoUrl" = EXCLUDED."videoUrl",
                "embedUrl" = EXCLUDED."embedUrl",
                "sourceId" = EXCLUDED."sourceId",
                "videoBroken" = false,
                "videoCheckedAt" = NOW(),
                "repairQueuedAt" = NULL,
                "dateModified" = NOW(),
                "updatedAt" = NOW()
            RETURNING "id"
            "#,
            &[
                &anime_id,
                &season,
                &number,
                &video_url,
                &candidate.page_url,
                &candidate.source_id,
            ],
        )
        .await?;
    let episode_id: String = ep_row.get("id");
    tx.execute(
        r#"INSERT INTO "EpisodeSource" ("id", "episodeId", "sourceId", "pageUrl", "audio", "verifiedAt", "createdAt", "updatedAt")
           VALUES (gen_random_uuid()::text, $1, $2, $3, $4::"AudioType", NOW(), NOW(), NOW())
           ON CONFLICT ("episodeId", "sourceId") DO UPDATE SET
             "pageUrl" = EXCLUDED."pageUrl", "audio" = EXCLUDED."audio",
             "verifiedAt" = NOW(), "lastError" = NULL, "updatedAt" = NOW()"#,
        &[&episode_id, &candidate.source_id, &candidate.page_url, &audio],
    )
    .await?;
    tx.execute(
        r#"UPDATE "WatchtowerJob" SET "status" = 'DONE', "lockedBy" = NULL, "lockedAt" = NULL,
           "lastError" = NULL, "updatedAt" = NOW() WHERE "id" = $1 AND "lockedBy" = $2 AND "status" = 'RUNNING'"#,
        &[&job.id, &job.locked_by],
    )
    .await?;
    tx.commit().await
}

async fn process_extract_job(client: &mut Client, job: &Job) -> Result<(), tokio_postgres::Error> {
    let episode = fetch_episode(client, job).await?;
    if let Some(ep) = episode.as_ref() {
        if !ep.video_broken {
            if let Some(video_url) = &ep.video_url {
                if matches!(media_is_live(video_url).await, Some(true)) {
                    finish_healthy(client, job, ep).await?;
                    log_event(
                        "extract_existing_source_still_live",
                        json!({"jobId": job.id}),
                    );
                    return Ok(());
                }
            }
        }
    }
    let candidates = extract_candidates(client, job, episode.as_ref()).await?;
    if candidates.is_empty() {
        handoff_no_valid_mapping(client, job).await?;
        log_event(
            "extract_no_valid_mapping_handed_to_node",
            json!({"jobId": job.id}),
        );
        return Ok(());
    }

    let mut browser_candidate = None;
    for candidate in candidates {
        let videos = match scrape_candidate(&candidate).await {
            Ok(ScrapeOutcome::Videos(videos)) => videos,
            Ok(ScrapeOutcome::BrowserRequired) => {
                browser_candidate = Some(candidate.clone());
                continue;
            }
            Err(()) => continue,
        };
        for video in videos {
            if matches!(media_is_live(&video).await, Some(true)) {
                if let Some(ep) = episode.as_ref() {
                    publish_repair(client, job, ep, &candidate, &video).await?;
                } else {
                    publish_extract(client, job, &candidate, &video).await?;
                }
                log_event(
                    "extract_source_published",
                    json!({"jobId": job.id, "sourceId": candidate.source_id}),
                );
                return Ok(());
            }
        }
    }

    if let Some(candidate) = browser_candidate {
        handoff_browser_required(client, job, &candidate).await?;
        log_event("extract_delegated_browser_source", json!({"jobId": job.id}));
        return Ok(());
    }

    fail_job(client, job, "rust_no_valid_alternative_source").await?;
    log_event("extract_alternatives_exhausted", json!({"jobId": job.id}));
    Ok(())
}

async fn process_job(client: &mut Client, job: &Job) -> Result<(), tokio_postgres::Error> {
    if job.job_type == "EXTRACT_EPISODE" {
        return process_extract_job(client, job).await;
    }
    let Some(episode) = fetch_episode(client, job).await? else {
        enqueue_scan_and_complete(client, job).await?;
        log_event(
            "repair_missing_episode_handed_to_catalog_scan",
            json!({"jobId": job.id}),
        );
        return Ok(());
    };
    if !episode.video_broken {
        if let Some(video_url) = &episode.video_url {
            match media_is_live(video_url).await {
                Some(true) => {
                    finish_healthy(client, job, &episode).await?;
                    log_event("repair_current_source_still_live", json!({"jobId": job.id}));
                    return Ok(());
                }
                None => {
                    // A timeout/403/429 is not evidence that the current URL is dead.
                    fail_job(client, job, "rust_current_media_probe_inconclusive").await?;
                    log_event("repair_probe_inconclusive_retry", json!({"jobId": job.id}));
                    return Ok(());
                }
                Some(false) => {}
            }
        }
    }
    let candidates = candidates(client, job, &episode).await?;
    if candidates.is_empty() {
        handoff_no_valid_mapping(client, job).await?;
        log_event(
            "repair_no_valid_mapping_handed_to_node",
            json!({"jobId": job.id}),
        );
        return Ok(());
    }

    let mut browser_candidate = None;
    for candidate in candidates {
        let videos = match scrape_candidate(&candidate).await {
            Ok(ScrapeOutcome::Videos(videos)) => videos,
            Ok(ScrapeOutcome::BrowserRequired) => {
                browser_candidate = Some(candidate.clone());
                continue;
            }
            Err(()) => continue,
        };
        for video in videos {
            match media_is_live(&video).await {
                Some(true) => {
                    publish_repair(client, job, &episode, &candidate, &video).await?;
                    log_event(
                        "repair_source_replaced",
                        json!({"jobId": job.id, "sourceId": candidate.source_id}),
                    );
                    return Ok(());
                }
                _ => continue,
            }
        }
    }
    if let Some(candidate) = browser_candidate {
        // The EpisodeSource row, audio, host and episode number were checked
        // before delegating this exact page to the existing Playwright adapter.
        handoff_browser_required(client, job, &candidate).await?;
        log_event("repair_delegated_browser_source", json!({"jobId": job.id}));
        return Ok(());
    }
    fail_job(client, job, "rust_no_valid_alternative_source").await?;
    log_event("repair_alternatives_exhausted", json!({"jobId": job.id}));
    Ok(())
}

fn backoff_seconds(attempt: i32) -> i64 {
    [900, 3600, 21600, 86400, 172800]
        .get(attempt.clamp(0, 4) as usize)
        .copied()
        .unwrap_or(172800)
}

async fn fail_job(client: &Client, job: &Job, message: &str) -> Result<(), tokio_postgres::Error> {
    let next_attempt = job.attempts + 1;
    let dead = next_attempt >= job.max_attempts;
    let backoff = backoff_seconds(job.attempts);
    client.execute(
        r#"UPDATE "WatchtowerJob" SET "status" = $1, "attempts" = $2,
           "lastError" = $3, "nextRunAt" = CASE WHEN $1 = 'PENDING' THEN NOW() + ($4 * INTERVAL '1 second') ELSE "nextRunAt" END,
           "lockedBy" = NULL, "lockedAt" = NULL, "updatedAt" = NOW()
           WHERE "id" = $5 AND "lockedBy" = $6 AND "status" = 'RUNNING'
             AND "lockedAt" > NOW() - ($7 * INTERVAL '1 second')"#,
        &[&if dead { "DEAD" } else { "PENDING" }, &next_attempt, &message, &backoff, &job.id, &job.locked_by, &LEASE_VALID_FOR_SECONDS],
    ).await?;
    Ok(())
}

async fn write_heartbeat() {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let _ = tokio::fs::write(HEARTBEAT_FILE, now.to_string()).await;
}

async fn healthcheck() -> bool {
    let Ok(contents) = tokio::fs::read_to_string(HEARTBEAT_FILE).await else {
        return false;
    };
    let Ok(timestamp) = contents.parse::<u64>() else {
        return false;
    };
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        .saturating_sub(timestamp)
        <= 45
}

async fn shutdown_signal() {
    #[cfg(unix)]
    {
        let mut terminate =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
                .expect("registrar SIGTERM");
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {},
            _ = terminate.recv() => {},
        }
    }
    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}

#[tokio::main]
async fn main() {
    if std::env::args().any(|arg| arg == "--healthcheck") {
        std::process::exit(if healthcheck().await { 0 } else { 1 });
    }
    let database_url = match env::var("DATABASE_URL") {
        Ok(url) => url,
        Err(_) => {
            eprintln!("{{\"event\":\"worker_start_failed\",\"reason\":\"DATABASE_URL ausente\"}}");
            std::process::exit(1);
        }
    };
    let enabled = env_bool("WT_RUST_REPAIR_ENABLED");
    let concurrency = env_concurrency("WT_RUST_CONCURRENCY", DEFAULT_RUST_CONCURRENCY);
    log_event(
        "worker_started",
        json!({
            "enabled": enabled,
            "concurrency": concurrency,
            "jobTypes": ["REPAIR_EPISODE", "EXTRACT_EPISODE"]
        }),
    );
    tokio::spawn(async {
        loop {
            write_heartbeat().await;
            sleep(Duration::from_secs(10)).await;
        }
    });
    let shutdown = shutdown_signal();
    tokio::pin!(shutdown);
    let (shutdown_tx, shutdown_rx) = watch::channel(false);
    let semaphore = Arc::new(Semaphore::new(concurrency));
    let mut in_flight = JoinSet::new();
    let mut client: Option<Client> = None;
    loop {
        while in_flight.try_join_next().is_some() {}
        if enabled {
            if client.is_none() {
                match connect(&database_url).await {
                    Ok(connection) => client = Some(connection),
                    Err(_) => {
                        log_event("postgres_reconnect_scheduled", json!({}));
                        tokio::select! {
                            _ = &mut shutdown => {
                                let _ = shutdown_tx.send(true);
                                break;
                            }
                            _ = sleep(Duration::from_secs(5)) => {}
                        }
                        continue;
                    }
                }
            }
            let permit = tokio::select! {
                _ = &mut shutdown => {
                    let _ = shutdown_tx.send(true);
                    break;
                }
                result = semaphore.clone().acquire_owned() => match result {
                    Ok(permit) => permit,
                    Err(_) => break,
                }
            };
            if let Some(db) = client.as_ref() {
                match claim(db).await {
                    Ok(Some(job)) => {
                        let task_db_url = database_url.clone();
                        let mut task_shutdown = shutdown_rx.clone();
                        in_flight.spawn(async move {
                            let _permit = permit;
                            let Ok(mut task_client) = connect_unlocked(&task_db_url).await else {
                                log_event("worker_task_connect_failed", json!({"jobId": job.id}));
                                return;
                            };
                            let heartbeat_task = tokio::spawn(heartbeat(
                                task_db_url.clone(),
                                job.id.clone(),
                                job.locked_by.clone(),
                            ));
                            let outcome = tokio::select! {
                                result = timeout(
                                    Duration::from_secs(180),
                                    process_job(&mut task_client, &job),
                                ) => Some(result),
                                _ = task_shutdown.changed() => None,
                            };
                            heartbeat_task.abort();
                            match outcome {
                                None => {
                                    let _ = release_for_retry(&task_client, &job).await;
                                    log_event("worker_shutdown", json!({"jobId": job.id}));
                                }
                                Some(Ok(Ok(()))) => {}
                                Some(Ok(Err(_))) | Some(Err(_)) => {
                                    let _ = fail_job(
                                        &task_client,
                                        &job,
                                        "rust_repair_transient_failure",
                                    )
                                    .await;
                                    log_event(
                                        "worker_attempt_failed",
                                        json!({"jobId": job.id, "jobType": job.job_type}),
                                    );
                                }
                            }
                        });
                    }
                    Ok(None) => {
                        drop(permit);
                        tokio::select! {
                            _ = &mut shutdown => {
                                let _ = shutdown_tx.send(true);
                                break;
                            }
                            _ = sleep(Duration::from_secs(2)) => {}
                        }
                    }
                    Err(_) => {
                        drop(permit);
                        client = None;
                        tokio::select! {
                            _ = &mut shutdown => {
                                let _ = shutdown_tx.send(true);
                                break;
                            }
                            _ = sleep(Duration::from_secs(5)) => {}
                        }
                    }
                }
            } else {
                drop(permit);
            }
        } else {
            tokio::select! {
                _ = &mut shutdown => {
                    let _ = shutdown_tx.send(true);
                    break;
                }
                _ = sleep(Duration::from_secs(5)) => {}
            }
        }
    }
    let _ = shutdown_tx.send(true);
    let drain = async { while in_flight.join_next().await.is_some() {} };
    let _ = timeout(Duration::from_secs(10), drain).await;
    log_event("worker_shutdown", json!({}));
}

#[cfg(test)]
mod tests {
    use super::episode_url_identity_conflict;
    use serde::Deserialize;

    fn episode_path_matches(
        url: &str,
        episode_number: i32,
        payload_season: Option<i32>,
        anime_slug: &str,
    ) -> bool {
        episode_url_identity_conflict(url, anime_slug, episode_number, payload_season).is_none()
    }

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct EpisodeIdentityFixture {
        name: String,
        url: String,
        anime_slug: String,
        episode_number: i32,
        season: Option<i32>,
        expected: Option<String>,
    }

    #[test]
    fn shared_episode_identity_fixtures_match_typescript() {
        let raw = include_str!("../../src/common/episode-identity.fixtures.json");
        let fixtures: Vec<EpisodeIdentityFixture> =
            serde_json::from_str(raw).expect("valid fixture json");
        assert!(!fixtures.is_empty());
        for fixture in fixtures {
            let actual = episode_url_identity_conflict(
                &fixture.url,
                &fixture.anime_slug,
                fixture.episode_number,
                fixture.season,
            );
            assert_eq!(
                actual,
                fixture.expected.as_deref(),
                "fixture mismatch for '{}': url={} slug={} ep={} season={:?}",
                fixture.name,
                fixture.url,
                fixture.anime_slug,
                fixture.episode_number,
                fixture.season
            );
            assert_eq!(
                episode_path_matches(
                    &fixture.url,
                    fixture.episode_number,
                    fixture.season,
                    &fixture.anime_slug
                ),
                fixture.expected.is_none(),
                "episode_path_matches mismatch for '{}'",
                fixture.name
            );
        }
    }

    #[test]
    fn rejects_explicit_episode_and_season_conflicts() {
        assert!(!episode_path_matches(
            "https://source.test/episodio/show-episodio-11/",
            10,
            Some(1),
            "show",
        ));
        assert!(!episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            Some(2),
            "show",
        ));
        assert!(!episode_path_matches(
            "https://source.test/episodio/show-3-episodio-10/",
            10,
            Some(2),
            "show",
        ));
        assert!(!episode_path_matches(
            "https://source.test/episodios/show-3x10/",
            10,
            Some(2),
            "show",
        ));
    }

    #[test]
    fn accepts_matching_coordinates_and_unknown_identity() {
        assert!(episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            Some(3),
            "show",
        ));
        assert!(episode_path_matches(
            "https://source.test/episodio/show-3-episodio-10/",
            10,
            Some(3),
            "show",
        ));
        assert!(episode_path_matches(
            "https://source.test/episodios/show-3x10/",
            10,
            Some(3),
            "show",
        ));
        assert!(episode_path_matches(
            "https://source.test/episode/show/10",
            10,
            Some(3),
            "show",
        ));
        assert!(episode_path_matches(
            "https://source.test/episodios/show-3x10/",
            10,
            None,
            "show",
        ));
    }

    #[test]
    fn franchise_slug_season_takes_precedence_over_internal_season() {
        assert!(!episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            Some(1),
            "show-2-dublado",
        ));
        assert!(!episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            Some(3),
            "show-2-dublado",
        ));
        assert!(!episode_path_matches(
            "https://source.test/episodio/alias-3rd-season-episodio-10/",
            10,
            Some(1),
            "show-2-dublado",
        ));
    }

    #[test]
    fn payload_season_only_applies_when_greater_than_one() {
        assert!(episode_path_matches(
            "https://source.test/episodio/show-2nd-season-episodio-10/",
            10,
            Some(1),
            "show-dublado",
        ));
        assert!(!episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            Some(2),
            "show-dublado",
        ));
    }

    #[test]
    fn anime_slug_season_can_identify_target_season() {
        assert!(episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            Some(1),
            "show-3-dublado",
        ));
        assert!(episode_path_matches(
            "https://source.test/episodio/show-3rd-season-episodio-10/",
            10,
            None,
            "show-3rd-season-dublado",
        ));
    }
}
