use axum::{
    Json,
    extract::{ConnectInfo, FromRequestParts, RawQuery, State as ExtractState},
    http::{HeaderMap, StatusCode, header, request::Parts},
    response::{IntoResponse, Response},
};
use reqwest::Client;
use serde::Serialize;
use serde_json::{Value, json};
use std::{
    collections::{HashMap, VecDeque},
    net::SocketAddr,
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::sync::Mutex;

const MAX_INT32: u64 = 2_147_483_647;
const MAX_EPISODE: u64 = 100_000;
const MAX_DURATION: u64 = 86_400;
const UPSTREAM_TIMEOUT: Duration = Duration::from_secs(4);

const MAL_HIT_TTL: Duration = Duration::from_secs(24 * 60 * 60);
const MAL_MISSING_TTL: Duration = Duration::from_secs(60 * 60);
const SKIP_HIT_TTL: Duration = Duration::from_secs(60 * 60);
const SKIP_EMPTY_TTL: Duration = Duration::from_secs(15 * 60);
const RATE_WINDOW: Duration = Duration::from_secs(60);
const RATE_LIMIT_MAX: u32 = 60;
const MAX_CACHE_ENTRIES: usize = 1_000;
const MAX_RATE_ENTRIES: usize = 2_000;
const MAX_RESPONSE: usize = 128 * 1024;

const NO_STORE_CACHE: &str = "no-store";
const HIT_CACHE: &str = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";
const EMPTY_CACHE: &str = "public, max-age=600, s-maxage=900, stale-while-revalidate=3600";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct SkipSegment {
    #[serde(rename = "type")]
    pub kind: &'static str,
    pub start: f64,
    pub end: f64,
}

#[derive(Clone, Copy)]
enum MalLookup {
    Hit(u64),
    Missing,
}

struct TimedCache<K, V> {
    map: HashMap<K, (V, Instant)>,
    order: VecDeque<K>,
    max: usize,
}

impl<K: Eq + std::hash::Hash + Clone, V: Clone> TimedCache<K, V> {
    fn new(max: usize) -> Self {
        Self {
            map: HashMap::new(),
            order: VecDeque::new(),
            max,
        }
    }

    fn get(&mut self, key: &K, now: Instant) -> Option<V> {
        let (value, expires_at) = self.map.get(key)?.clone();
        if now >= expires_at {
            self.map.remove(key);
            self.order.retain(|k| k != key);
            return None;
        }
        Some(value)
    }

    fn insert(&mut self, key: K, value: V, ttl: Duration, now: Instant) {
        if self.map.len() >= self.max && !self.map.contains_key(&key) {
            self.map.retain(|_, (_, exp)| now < *exp);
            if self.map.len() < self.order.len() {
                self.order.retain(|k| self.map.contains_key(k));
            }
            while self.map.len() >= self.max {
                let Some(oldest) = self.order.pop_front() else {
                    break;
                };
                self.map.remove(&oldest);
            }
        }
        if !self.map.contains_key(&key) {
            self.order.push_back(key.clone());
        }
        self.map.insert(key, (value, now + ttl));
    }
}

struct RateEntry {
    count: u32,
    reset_at: Instant,
}

struct RateLimiter {
    entries: HashMap<String, RateEntry>,
    order: VecDeque<String>,
}

impl RateLimiter {
    fn new() -> Self {
        Self {
            entries: HashMap::new(),
            order: VecDeque::new(),
        }
    }

    fn allow(&mut self, key: String, now: Instant) -> bool {
        while let Some(oldest) = self.order.front()
            && self
                .entries
                .get(oldest)
                .is_none_or(|entry| now >= entry.reset_at)
        {
            self.entries.remove(oldest);
            self.order.pop_front();
        }
        if let Some(entry) = self.entries.get_mut(&key) {
            entry.count = entry.count.saturating_add(1);
            return entry.count <= RATE_LIMIT_MAX;
        }
        if self.entries.len() >= MAX_RATE_ENTRIES {
            return false;
        }
        self.order.push_back(key.clone());
        self.entries.insert(
            key,
            RateEntry {
                count: 1,
                reset_at: now + RATE_WINDOW,
            },
        );
        true
    }
}

struct Inner {
    client: Option<Client>,
    trust_proxy: bool,
    trust_cloudflare: bool,
    anilist_url: String,
    aniskip_url: String,
    mal_cache: Mutex<TimedCache<u64, MalLookup>>,
    skip_cache: Mutex<TimedCache<String, Vec<SkipSegment>>>,
    rate_limit: Mutex<RateLimiter>,
}

#[derive(Clone)]
pub struct State(Arc<Inner>);

impl State {
    pub fn new() -> Self {
        Self::with_upstreams("https://graphql.anilist.co", "https://api.aniskip.com")
    }

    pub fn with_upstreams(anilist_url: &str, aniskip_url: &str) -> Self {
        let client = Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(UPSTREAM_TIMEOUT)
            .timeout(UPSTREAM_TIMEOUT)
            .build()
            .map_err(|_| tracing::error!("Cliente HTTP de skip-times indisponível"))
            .ok();
        Self(Arc::new(Inner {
            client,
            trust_proxy: std::env::var("TRUST_PROXY").is_ok_and(|v| v == "true"),
            trust_cloudflare: std::env::var("TRUST_CLOUDFLARE").is_ok_and(|v| v == "true"),
            anilist_url: anilist_url.trim_end_matches('/').to_owned(),
            aniskip_url: aniskip_url.trim_end_matches('/').to_owned(),
            mal_cache: Mutex::new(TimedCache::new(MAX_CACHE_ENTRIES)),
            skip_cache: Mutex::new(TimedCache::new(MAX_CACHE_ENTRIES)),
            rate_limit: Mutex::new(RateLimiter::new()),
        }))
    }
}

fn json_list(status: StatusCode, body: Vec<SkipSegment>, cache: &'static str) -> Response {
    (status, [(header::CACHE_CONTROL, cache)], Json(body)).into_response()
}

fn parse_positive_int(raw: Option<&Vec<String>>, max: u64) -> Option<u64> {
    let values = raw?;
    if values.len() != 1 {
        return None;
    }
    let val = values[0].as_str();
    let bytes = val.as_bytes();
    if bytes.is_empty()
        || !(b'1'..=b'9').contains(&bytes[0])
        || !bytes[1..].iter().all(u8::is_ascii_digit)
    {
        return None;
    }
    let parsed = val.parse::<u64>().ok()?;
    (parsed <= max).then_some(parsed)
}

pub struct OptionalClientAddr(Option<SocketAddr>);

impl<S: Send + Sync> FromRequestParts<S> for OptionalClientAddr {
    type Rejection = std::convert::Infallible;
    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        Ok(Self(
            parts
                .extensions
                .get::<ConnectInfo<SocketAddr>>()
                .map(|c| c.0),
        ))
    }
}

fn client_key(
    trusted: Option<&HeaderMap>,
    trust_cloudflare: bool,
    addr: Option<SocketAddr>,
) -> String {
    // TRUST_PROXY pressupõe que o proxy reverso sobrescreve x-real-ip / x-forwarded-for.
    // cf-connecting-ip só é confiado quando TRUST_CLOUDFLARE=true está explícito.
    if let Some(headers) = trusted {
        let names: &[&str] = if trust_cloudflare {
            &["cf-connecting-ip", "x-real-ip", "x-forwarded-for"]
        } else {
            &["x-real-ip", "x-forwarded-for"]
        };
        for name in names {
            if let Some(ip) = headers
                .get_all(*name)
                .iter()
                .next_back()
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.rsplit(',').next())
                .and_then(|v| v.trim().parse::<std::net::IpAddr>().ok())
            {
                return ip.to_canonical().to_string();
            }
        }
    }
    addr.map_or_else(
        || "local".to_owned(),
        |info| info.ip().to_canonical().to_string(),
    )
}

pub fn sanitize_results(raw: &[Value], duration: u64) -> Vec<SkipSegment> {
    let max_duration = duration as f64;
    let mut valid = Vec::new();
    for item in raw {
        let Some(obj) = item.as_object() else {
            continue;
        };
        let kind = match obj.get("skipType").and_then(Value::as_str) {
            Some("op") => "op",
            Some("ed") => "ed",
            _ => continue,
        };
        let Some(interval) = obj.get("interval").and_then(Value::as_object) else {
            continue;
        };
        let Some(start) = interval.get("startTime").and_then(Value::as_f64) else {
            continue;
        };
        let Some(end) = interval.get("endTime").and_then(Value::as_f64) else {
            continue;
        };
        if start.is_finite()
            && end.is_finite()
            && start >= 0.0
            && start < end
            && end <= max_duration
        {
            valid.push(SkipSegment { kind, start, end });
        }
    }
    valid.sort_by(|a, b| {
        a.start
            .total_cmp(&b.start)
            .then_with(|| a.end.total_cmp(&b.end))
    });

    let mut deduped = Vec::with_capacity(valid.len());
    let mut last_op: Option<f64> = None;
    let mut last_ed: Option<f64> = None;
    for seg in valid {
        let last = if seg.kind == "op" {
            &mut last_op
        } else {
            &mut last_ed
        };
        if last.is_some_and(|prev| seg.start < prev) {
            continue;
        }
        *last = Some(seg.end);
        deduped.push(seg);
    }
    deduped
}

enum LookupOutcome {
    Hit(u64),
    Missing,
    Error,
}

async fn read_payload(response: reqwest::Response) -> Option<Value> {
    serde_json::from_slice(&crate::backend::read_body(response, MAX_RESPONSE).await?).ok()
}

async fn resolve_mal_id(state: &State, id: u64) -> LookupOutcome {
    let now = Instant::now();
    if let Some(hit) = state.0.mal_cache.lock().await.get(&id, now) {
        return match hit {
            MalLookup::Hit(mal_id) => LookupOutcome::Hit(mal_id),
            MalLookup::Missing => LookupOutcome::Missing,
        };
    }

    let body = json!({
        "query": "query($id:Int!){Media(id:$id,type:ANIME){idMal}}",
        "variables": { "id": id }
    });
    let Some(client) = &state.0.client else {
        return LookupOutcome::Error;
    };
    let Ok(res) = client
        .post(&state.0.anilist_url)
        .header(header::CONTENT_TYPE, "application/json")
        .json(&body)
        .send()
        .await
    else {
        return LookupOutcome::Error;
    };
    if !res.status().is_success() {
        return LookupOutcome::Error;
    }
    let Some(payload) = read_payload(res).await else {
        return LookupOutcome::Error;
    };
    if payload
        .get("errors")
        .and_then(Value::as_array)
        .is_some_and(|arr| !arr.is_empty())
    {
        return LookupOutcome::Error;
    }
    let Some(data) = payload.get("data").and_then(Value::as_object) else {
        return LookupOutcome::Error;
    };
    let Some(media) = data.get("Media") else {
        return LookupOutcome::Error;
    };

    let now = Instant::now();
    if media.is_null() {
        state
            .0
            .mal_cache
            .lock()
            .await
            .insert(id, MalLookup::Missing, MAL_MISSING_TTL, now);
        return LookupOutcome::Missing;
    }
    let Some(media_obj) = media.as_object() else {
        return LookupOutcome::Error;
    };
    let Some(id_mal) = media_obj.get("idMal") else {
        return LookupOutcome::Error;
    };
    if id_mal.is_null() {
        state
            .0
            .mal_cache
            .lock()
            .await
            .insert(id, MalLookup::Missing, MAL_MISSING_TTL, now);
        return LookupOutcome::Missing;
    }
    if let Some(mal_id) = id_mal.as_u64().filter(|n| *n > 0 && *n <= MAX_INT32) {
        state
            .0
            .mal_cache
            .lock()
            .await
            .insert(id, MalLookup::Hit(mal_id), MAL_HIT_TTL, now);
        return LookupOutcome::Hit(mal_id);
    }
    LookupOutcome::Error
}

pub async fn get(
    ExtractState(state): ExtractState<State>,
    OptionalClientAddr(addr): OptionalClientAddr,
    headers: HeaderMap,
    raw: RawQuery,
) -> Response {
    let mut params: HashMap<String, Vec<String>> = HashMap::new();
    for (k, v) in
        url::form_urlencoded::parse(raw.0.as_deref().unwrap_or("").as_bytes()).into_owned()
    {
        params.entry(k).or_default().push(v);
    }

    let has_mal = params.contains_key("malId");
    let has_anilist = params.contains_key("anilistId");
    if has_mal == has_anilist {
        return json_list(StatusCode::BAD_REQUEST, Vec::new(), NO_STORE_CACHE);
    }

    let id_key = if has_mal { "malId" } else { "anilistId" };
    let Some(id) = parse_positive_int(params.get(id_key), MAX_INT32) else {
        return json_list(StatusCode::BAD_REQUEST, Vec::new(), NO_STORE_CACHE);
    };
    let Some(episode) = parse_positive_int(params.get("episode"), MAX_EPISODE) else {
        return json_list(StatusCode::BAD_REQUEST, Vec::new(), NO_STORE_CACHE);
    };
    let Some(duration) = parse_positive_int(params.get("duration"), MAX_DURATION) else {
        return json_list(StatusCode::BAD_REQUEST, Vec::new(), NO_STORE_CACHE);
    };

    let key = client_key(
        state.0.trust_proxy.then_some(&headers),
        state.0.trust_cloudflare,
        addr,
    );
    if !state.0.rate_limit.lock().await.allow(key, Instant::now()) {
        return json_list(StatusCode::TOO_MANY_REQUESTS, Vec::new(), NO_STORE_CACHE);
    }

    let mal_id = if has_mal {
        id
    } else {
        match resolve_mal_id(&state, id).await {
            LookupOutcome::Hit(mal_id) => mal_id,
            LookupOutcome::Missing => return json_list(StatusCode::OK, Vec::new(), EMPTY_CACHE),
            LookupOutcome::Error => return json_list(StatusCode::OK, Vec::new(), NO_STORE_CACHE),
        }
    };

    let cache_key = format!("{mal_id}:{episode}:{duration}");
    if let Some(cached) = state
        .0
        .skip_cache
        .lock()
        .await
        .get(&cache_key, Instant::now())
    {
        let cache = if cached.is_empty() {
            EMPTY_CACHE
        } else {
            HIT_CACHE
        };
        return json_list(StatusCode::OK, cached, cache);
    }

    let url = format!(
        "{}/v2/skip-times/{mal_id}/{episode}?types=op&types=ed&episodeLength={duration}",
        state.0.aniskip_url
    );
    let Some(client) = &state.0.client else {
        return json_list(StatusCode::OK, Vec::new(), NO_STORE_CACHE);
    };
    let Ok(res) = client.get(&url).send().await else {
        return json_list(StatusCode::OK, Vec::new(), NO_STORE_CACHE);
    };

    if res.status() == StatusCode::NOT_FOUND {
        state.0.skip_cache.lock().await.insert(
            cache_key,
            Vec::new(),
            SKIP_EMPTY_TTL,
            Instant::now(),
        );
        return json_list(StatusCode::OK, Vec::new(), EMPTY_CACHE);
    }
    if !res.status().is_success() {
        return json_list(StatusCode::OK, Vec::new(), NO_STORE_CACHE);
    }
    let Some(payload) = read_payload(res).await else {
        return json_list(StatusCode::OK, Vec::new(), NO_STORE_CACHE);
    };
    if payload.get("found") == Some(&Value::Bool(false)) {
        state.0.skip_cache.lock().await.insert(
            cache_key,
            Vec::new(),
            SKIP_EMPTY_TTL,
            Instant::now(),
        );
        return json_list(StatusCode::OK, Vec::new(), EMPTY_CACHE);
    }
    let Some(results) = payload
        .as_object()
        .filter(|obj| obj.get("found") == Some(&Value::Bool(true)))
        .and_then(|obj| obj.get("results"))
        .and_then(Value::as_array)
    else {
        return json_list(StatusCode::OK, Vec::new(), NO_STORE_CACHE);
    };

    let times = sanitize_results(results, duration);
    let ttl = if times.is_empty() {
        SKIP_EMPTY_TTL
    } else {
        SKIP_HIT_TTL
    };
    let cache = if times.is_empty() {
        EMPTY_CACHE
    } else {
        HIT_CACHE
    };
    state
        .0
        .skip_cache
        .lock()
        .await
        .insert(cache_key, times.clone(), ttl, Instant::now());
    json_list(StatusCode::OK, times, cache)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        Router,
        body::to_bytes,
        routing::{get as axum_get, post as axum_post},
    };
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::net::TcpListener;
    use tower::ServiceExt;

    #[test]
    fn direct_and_proxied_client_keys() {
        let peer = Some("192.0.2.15:80".parse().unwrap());
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-forwarded-for",
            "198.51.100.2, ::ffff:203.0.113.4".parse().unwrap(),
        );
        headers.insert("cf-connecting-ip", "198.51.100.99".parse().unwrap());
        assert_eq!(client_key(None, false, peer), "192.0.2.15");
        assert_eq!(client_key(None, true, peer), "192.0.2.15");
        // Sem TRUST_CLOUDFLARE=true, cf-connecting-ip spoofing é ignorado.
        assert_eq!(client_key(Some(&headers), false, peer), "203.0.113.4");
        // Com TRUST_CLOUDFLARE=true, cf-connecting-ip tem precedência.
        assert_eq!(client_key(Some(&headers), true, peer), "198.51.100.99");
        headers.insert("x-real-ip", "2001:db8::10".parse().unwrap());
        assert_eq!(client_key(Some(&headers), false, peer), "2001:db8::10");
        assert_eq!(client_key(Some(&headers), true, peer), "198.51.100.99");
        headers.insert("x-forwarded-for", "invalid".parse().unwrap());
        headers.remove("x-real-ip");
        assert_eq!(client_key(Some(&headers), false, peer), "192.0.2.15");
    }

    #[test]
    fn expired_skip_keys_do_not_evict_fresh_results() {
        let mut cache = TimedCache::new(2);
        let now = Instant::now();
        cache.insert(1, "old", SKIP_EMPTY_TTL, now);
        cache.insert(2, "second", SKIP_HIT_TTL, now);
        let later = now + SKIP_EMPTY_TTL;
        assert_eq!(cache.get(&1, later), None);
        cache.insert(1, "fresh", SKIP_HIT_TTL, later);
        cache.insert(3, "third", SKIP_HIT_TTL, later);
        assert_eq!(cache.get(&1, later), Some("fresh"));
        cache.insert(4, "fourth", SKIP_HIT_TTL, later + SKIP_HIT_TTL);
        assert_eq!(cache.order.len(), cache.map.len());
    }

    #[test]
    fn expired_rate_windows_release_their_keys() {
        let mut limiter = RateLimiter::new();
        let now = Instant::now();
        for window in 0..3 {
            for id in 0..MAX_RATE_ENTRIES {
                assert!(limiter.allow(format!("{window}-{id}"), now + RATE_WINDOW * window));
            }
            assert_eq!(limiter.order.len(), MAX_RATE_ENTRIES);
            assert!(!limiter.allow("extra".into(), now + RATE_WINDOW * window));
        }
    }

    #[test]
    fn sanitizes_sorts_and_deduplicates_intervals() {
        let raw = vec![
            json!({ "skipType": "ed", "interval": { "startTime": 1290, "endTime": 1380 } }),
            json!({ "skipType": "op", "interval": { "startTime": 0, "endTime": 90.5 } }),
            json!({ "skipType": "op", "interval": { "startTime": 30, "endTime": 110 } }),
            json!({ "skipType": "recap", "interval": { "startTime": 100, "endTime": 200 } }),
            json!({ "skipType": "op", "interval": { "startTime": -1, "endTime": 99 } }),
            json!({ "skipType": "ed", "interval": { "startTime": 1200, "endTime": 1441 } }),
            json!({ "skipType": "op", "interval": { "startTime": 42, "endTime": 42 } }),
            json!({ "skipType": "op", "interval": { "startTime": "0", "endTime": 91 } }),
            Value::Null,
        ];
        assert_eq!(
            sanitize_results(&raw, 1440),
            vec![
                SkipSegment {
                    kind: "op",
                    start: 0.0,
                    end: 90.5
                },
                SkipSegment {
                    kind: "ed",
                    start: 1290.0,
                    end: 1380.0
                },
            ]
        );
    }

    #[tokio::test]
    async fn validates_queries_caches_and_rate_limits() {
        let hits = Arc::new(AtomicUsize::new(0));
        let hits_clone = hits.clone();
        let upstream = Router::new()
            .route(
                "/anilist",
                axum_post(|| async { Json(json!({ "data": { "Media": { "idMal": 20 } } })) }),
            )
            .route(
                "/v2/skip-times/{mal_id}/{ep}",
                axum_get(move || {
                    let hits = hits_clone.clone();
                    async move {
                        hits.fetch_add(1, Ordering::Relaxed);
                        Json(json!({
                            "found": true,
                            "results": [
                                { "skipType": "op", "interval": { "startTime": 5, "endTime": 95 } }
                            ]
                        }))
                    }
                }),
            );
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move { axum::serve(listener, upstream).await.unwrap() });

        let state =
            State::with_upstreams(&format!("http://{addr}/anilist"), &format!("http://{addr}"));
        let app = Router::new()
            .route("/api/skip-times", axum_get(get))
            .with_state(state);

        // Invalid query rejected with 400 and no-store
        for bad in [
            "episode=1&duration=1440",
            "malId=20&anilistId=123&episode=1&duration=1440",
            "malId=0&episode=1&duration=1440",
            "malId=1&malId=2&episode=1&duration=1440",
            "malId=20&episode=1&duration=86401",
        ] {
            let res = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .uri(format!("/api/skip-times?{bad}"))
                        .body(axum::body::Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::BAD_REQUEST, "failed on {bad}");
            assert_eq!(res.headers()[header::CACHE_CONTROL], NO_STORE_CACHE);
        }

        // First request hits upstream and caches
        let req = || {
            axum::http::Request::builder()
                .uri("/api/skip-times?anilistId=123&episode=7&duration=1440")
                .header("x-forwarded-for", "198.51.100.10")
                .body(axum::body::Body::empty())
                .unwrap()
        };
        let res = app.clone().oneshot(req()).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        assert_eq!(res.headers()[header::CACHE_CONTROL], HIT_CACHE);
        let body = to_bytes(res.into_body(), 4096).await.unwrap();
        let parsed: Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(parsed, json!([{ "type": "op", "start": 5.0, "end": 95.0 }]));
        assert_eq!(hits.load(Ordering::Relaxed), 1);

        // Second request uses cache (still 1 upstream hit)
        let res2 = app.clone().oneshot(req()).await.unwrap();
        assert_eq!(res2.status(), StatusCode::OK);
        assert_eq!(hits.load(Ordering::Relaxed), 1);

        // Rate limit at 61st request from same IP (res was #1, res2 was #2)
        for _ in 3..=60 {
            let r = app.clone().oneshot(req()).await.unwrap();
            assert_eq!(r.status(), StatusCode::OK);
        }
        let limited = app.clone().oneshot(req()).await.unwrap();
        assert_eq!(limited.status(), StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(limited.headers()[header::CACHE_CONTROL], NO_STORE_CACHE);
    }
}
