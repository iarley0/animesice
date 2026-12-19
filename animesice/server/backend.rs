use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant},
};

use axum::{
    Extension,
    body::Body,
    extract::Request,
    http::{StatusCode, header},
    response::Response,
};
use reqwest::{Client, Url};
use serde_json::Value;
use tokio::sync::Mutex;

const MAX_JSON: usize = 8 * 1024 * 1024;
const MAX_ENTRIES: usize = 128;
const MAX_ENTRY: usize = 512 * 1024;

#[derive(Default)]
enum Entry {
    #[default]
    Empty,
    Ready(Instant, Vec<u8>),
    Failed(Instant, StatusCode),
    Uncacheable(Instant),
}

// Cada chave tem sua própria fila. Invalidar remove a referência mesmo com um fetch em curso.
type Cache = HashMap<String, Arc<Mutex<Entry>>>;

#[derive(Clone)]
pub struct Backend {
    pub client: Client,
    pub api: String,
    pub site: String,
    cache: Arc<Mutex<Cache>>,
}

impl Backend {
    pub fn new(api: &str, site: String) -> Result<Self, Box<dyn std::error::Error>> {
        let mut base = Url::parse(api.trim())?;
        if !matches!(base.scheme(), "https" | "http")
            || !base.username().is_empty()
            || base.password().is_some()
            || base.query().is_some()
            || base.fragment().is_some()
        {
            return Err("API_URL deve ser uma base HTTP(S) sem credenciais ou query".into());
        }
        let mut path = base.path().trim_end_matches('/').to_owned();
        if !path.ends_with("/api") {
            path.push_str("/api");
        }
        base.set_path(&path);
        let client = Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(4))
            .timeout(Duration::from_secs(15))
            .pool_max_idle_per_host(16)
            .build()?;
        Ok(Self {
            client,
            api: base.into(),
            site,
            cache: Default::default(),
        })
    }

    fn url(&self, path: &str) -> Option<Url> {
        let url = Url::parse(&format!("{}{path}", self.api)).ok()?;
        (path.starts_with('/')
            && url.as_str().starts_with(&format!("{}/", self.api))
            && url.fragment().is_none())
        .then_some(url)
    }

    async fn fetch(&self, path: &str) -> Result<reqwest::Response, StatusCode> {
        let url = self.url(path).ok_or(StatusCode::BAD_REQUEST)?;
        // Budget total ~10.5s (2 tentativas * 5s + 1 espera) para caber no timeout por request.
        for attempt in 0..=1 {
            if attempt > 0 {
                tokio::time::sleep(Duration::from_millis(250)).await;
            }
            match self
                .client
                .get(url.clone())
                .timeout(Duration::from_secs(5))
                .send()
                .await
            {
                Ok(r) if r.status().is_success() => return Ok(r),
                Ok(r) if r.status() == StatusCode::NOT_FOUND => return Err(StatusCode::NOT_FOUND),
                Ok(r) if !matches!(r.status().as_u16(), 429 | 500 | 502 | 503 | 504) => {
                    return Err(StatusCode::BAD_GATEWAY);
                }
                _ => {}
            }
        }
        tracing::warn!("API indisponível após tentativas de leitura");
        Err(StatusCode::SERVICE_UNAVAILABLE)
    }

    pub async fn get(&self, path: &str, ttl: u64) -> Option<Value> {
        self.get_required(path, ttl).await.ok()
    }

    pub async fn get_required(&self, path: &str, ttl: u64) -> Result<Value, StatusCode> {
        if ttl == 0 || path.len() > 2048 {
            return read_json(self.fetch(path).await?)
                .await
                .ok_or(StatusCode::BAD_GATEWAY);
        }
        let entry = {
            let mut cache = self.cache.lock().await;
            if cache.len() >= MAX_ENTRIES
                && !cache.contains_key(path)
                && let Some(key) = cache.keys().next().cloned()
            {
                cache.remove(&key);
            }
            cache.entry(path.to_owned()).or_default().clone()
        };
        let started = Instant::now();
        // Budget por request (abaixo do timeout do cliente/proxy): 2 tentativas * 5s
        // + 250ms de espera = ~10.25s de fetch; lock espera com folga limitada.
        let mut cached = tokio::time::timeout(Duration::from_secs(15), entry.lock())
            .await
            .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
        match &*cached {
            Entry::Ready(time, body) if time.elapsed().as_secs() < ttl => {
                return serde_json::from_slice(body).map_err(|_| StatusCode::BAD_GATEWAY);
            }
            // Serve stale em falha/transiente do upstream em vez de hard-fail.
            Entry::Ready(_, body) => match self.fetch_entry(path).await {
                Ok((data, entry)) => {
                    *cached = entry;
                    return Ok(data);
                }
                Err(status)
                    if matches!(
                        status,
                        StatusCode::BAD_GATEWAY | StatusCode::SERVICE_UNAVAILABLE
                    ) =>
                {
                    return serde_json::from_slice(body).map_err(|_| status);
                }
                Err(status) => {
                    *cached = Entry::Failed(Instant::now(), status);
                    return Err(status);
                }
            },
            // Só quem já aguardava a consulta compartilha a falha.
            Entry::Failed(time, status) if *time >= started => return Err(*status),
            Entry::Uncacheable(time) if *time >= started => {
                drop(cached);
                return read_json(self.fetch(path).await?)
                    .await
                    .ok_or(StatusCode::BAD_GATEWAY);
            }
            _ => {}
        }
        match self.fetch_entry(path).await {
            Ok((data, entry)) => {
                *cached = entry;
                Ok(data)
            }
            Err(status) => {
                *cached = Entry::Failed(Instant::now(), status);
                Err(status)
            }
        }
    }

    async fn fetch_entry(&self, path: &str) -> Result<(Value, Entry), StatusCode> {
        let response = self.fetch(path).await?;
        let headers = response.headers();
        let shared = !headers.contains_key(header::SET_COOKIE)
            && headers.get_all(header::CACHE_CONTROL).iter().all(|value| {
                value.to_str().is_ok_and(|s| {
                    !s.split(',').any(|part| {
                        matches!(
                            part.split('=')
                                .next()
                                .unwrap_or("")
                                .trim()
                                .to_ascii_lowercase()
                                .as_str(),
                            "private" | "no-store" | "no-cache"
                        )
                    })
                })
            });
        let bytes = read_body(response).await.ok_or(StatusCode::BAD_GATEWAY)?;
        let data = serde_json::from_slice(&bytes).map_err(|_| StatusCode::BAD_GATEWAY)?;
        let entry = if shared && bytes.len() <= MAX_ENTRY {
            Entry::Ready(Instant::now(), bytes)
        } else {
            Entry::Uncacheable(Instant::now())
        };
        Ok((data, entry))
    }

    pub async fn invalidate(&self) {
        self.cache.lock().await.clear();
    }
}

pub async fn read_body(mut response: reqwest::Response) -> Option<Vec<u8>> {
    if response
        .content_length()
        .is_some_and(|size| size > MAX_JSON as u64)
    {
        return None;
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.ok()? {
        if bytes.len() + chunk.len() > MAX_JSON {
            return None;
        }
        bytes.extend_from_slice(&chunk);
    }
    Some(bytes)
}

pub async fn read_json(response: reqwest::Response) -> Option<Value> {
    serde_json::from_slice(&read_body(response).await?).ok()
}

// Preview local com cookies first-party. Nunca replica Host ou cabeçalhos de proxy.
pub async fn proxy(
    Extension(backend): Extension<Backend>,
    request: Request,
) -> Result<Response, StatusCode> {
    let (parts, body) = request.into_parts();
    let path = parts
        .uri
        .path_and_query()
        .and_then(|p| p.as_str().strip_prefix("/api"))
        .ok_or(StatusCode::BAD_REQUEST)?;
    let url = backend.url(path).ok_or(StatusCode::BAD_REQUEST)?;
    let mut outbound = backend
        .client
        .request(parts.method, url)
        .timeout(Duration::from_secs(300));
    for (key, value) in &parts.headers {
        if matches!(
            key.as_str(),
            "accept"
                | "authorization"
                | "cookie"
                | "content-type"
                | "origin"
                | "referer"
                | "range"
                | "if-range"
                | "if-none-match"
                | "if-modified-since"
                | "user-agent"
                | "sec-fetch-site"
                | "x-csrf-token"
        ) {
            outbound = outbound.header(key, value);
        }
    }
    let mut source = outbound
        .body(reqwest::Body::wrap_stream(body.into_data_stream()))
        .send()
        .await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    let mut headers = std::mem::take(source.headers_mut());
    for key in [
        "connection",
        "transfer-encoding",
        "keep-alive",
        "upgrade",
        "trailer",
    ] {
        headers.remove(key);
    }
    let status = source.status();
    let mut response = Response::new(Body::from_stream(source.bytes_stream()));
    *response.status_mut() = status;
    *response.headers_mut() = headers;
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Router, routing::get};
    use std::sync::atomic::{AtomicUsize, Ordering};

    #[tokio::test]
    async fn simultaneous_reads_share_failed_retries_but_later_reads_recover() {
        let hits = Arc::new(AtomicUsize::new(0));
        let counter = hits.clone();
        let api = Router::new().route(
            "/api/latest",
            get(move || {
                let hit = counter.fetch_add(1, Ordering::Relaxed);
                async move {
                    // 2 tentativas por fetch: falha enquanto hit < 2.
                    let status = if hit < 2 {
                        StatusCode::SERVICE_UNAVAILABLE
                    } else {
                        StatusCode::OK
                    };
                    (
                        status,
                        [(header::CACHE_CONTROL, "private, no-store")],
                        axum::Json(hit),
                    )
                }
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let backend = Backend::new(
            &format!("http://{}", listener.local_addr().unwrap()),
            String::new(),
        )
        .unwrap();
        tokio::spawn(async move { axum::serve(listener, api).await.unwrap() });

        let read = || backend.get_required("/latest", 60);
        let (a, b, c) = tokio::join!(read(), read(), read());
        for result in [a, b, c] {
            assert_eq!(result, Err(StatusCode::SERVICE_UNAVAILABLE));
        }
        // Leituras simultâneas compartilham a mesma tentativa (2 hits); leituras
        // posteriores recuperam (endpoint é no-store/uncacheable, então refaz fetch).
        assert_eq!(hits.load(Ordering::Relaxed), 2);
        assert_eq!(read().await.unwrap(), 2);
        assert_eq!(read().await.unwrap(), 3);
    }
}
