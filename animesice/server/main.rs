mod api;
mod backend;
mod images;
mod pages;
mod seo;

use std::{
    collections::HashMap,
    env,
    future::IntoFuture,
    io::{self, ErrorKind, Write},
    net::{IpAddr, SocketAddr},
    process::ExitCode,
    sync::{LazyLock, OnceLock},
    time::{Duration, Instant},
};

use axum::{
    Extension, Router,
    body::{Body, to_bytes},
    extract::{MatchedPath, Request, State},
    http::{HeaderValue, Method, StatusCode, Uri, header, uri::Authority},
    middleware::{self, Next},
    response::{IntoResponse, Redirect, Response},
    routing::{any, get},
    serve::ListenerExt,
};
use backend::Backend;
use pages::PageConfig;
use regex::Regex;
use rustjx::{App, Assets, RedirectKind};
use serde::Deserialize;
use tower_http::{
    catch_panic::CatchPanicLayer,
    compression::{CompressionLayer, CompressionLevel},
    services::ServeDir,
};
use url::Url;

#[derive(Deserialize)]
struct ChunkManifest {
    entry: String,
    views: HashMap<String, Vec<String>>,
}

#[derive(Deserialize)]
struct PropsView {
    view: String,
}

static CHUNK_MANIFEST: LazyLock<ChunkManifest> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../dist/chunks-manifest.json")).unwrap_or_else(|_| {
        ChunkManifest {
            entry: String::new(),
            views: HashMap::new(),
        }
    })
});

struct SilentBrokenPipeStdout;

impl Write for SilentBrokenPipeStdout {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        match io::stdout().write(buf) {
            Err(err) if err.kind() == ErrorKind::BrokenPipe => Ok(buf.len()),
            other => other,
        }
    }

    fn flush(&mut self) -> io::Result<()> {
        match io::stdout().flush() {
            Err(err) if err.kind() == ErrorKind::BrokenPipe => Ok(()),
            other => other,
        }
    }
}

static ICU_INIT: OnceLock<Result<(), &'static str>> = OnceLock::new();

const ASSETS: Assets = Assets {
    server: include_str!("../dist/server.js"),
    client: include_str!("../dist/client.js"),
    styles: include_str!("../dist/style.css"),
    pages: include!("../dist/routes.rs"),
};

const REDIRECTS: &[(&str, &str)] = &[
    ("/favicon.ico", "/icons/favicon.ico"),
    ("/pedidos", "/comunidade/pedidos"),
    ("/sugestoes", "/comunidade/sugestoes"),
    ("/regras", "/comunidade/regras"),
    ("/login", "/entrar"),
    ("/register", "/cadastro"),
    ("/settings", "/configuracoes"),
    ("/me", "/minha-conta"),
    ("/users/{userName}", "/usuarios/{userName}"),
    ("/room/{slug}", "/sala/{slug}"),
    ("/gacha/invent%C3%A1rio", "/gacha/inventario"),
    ("/admin/gacha/capas", "/admin/gacha/cosmeticos/capas"),
    ("/admin/gacha/skins", "/admin/gacha/cosmeticos/skins"),
    ("/gacha/collection", "/gacha/cartas"),
    ("/gacha/crystals", "/gacha/cristais"),
    ("/gacha/encyclopedia", "/gacha/enciclopedia"),
    ("/gacha/trades", "/gacha/mercado"),
    ("/gacha/trocas", "/gacha/mercado"),
];

#[derive(Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
struct PublicConfig {
    public_api_url: String,
    public_site_url: String,
    public_asset_url: String,
    include_local_api: String,
    mock_backend_port: String,
    #[serde(default = "default_false")]
    episode_fast_shell_enabled: String,
}

fn default_false() -> String {
    "false".into()
}

fn non_empty_env(keys: &[&str]) -> Option<String> {
    keys.iter().find_map(|key| {
        env::var(key)
            .ok()
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
    })
}

#[derive(Clone)]
struct Policy {
    site: String,
    asset_host: Option<String>,
    csp: HeaderValue,
    csp_report_only: Option<HeaderValue>,
    admin_csp: HeaderValue,
    editor_csp: HeaderValue,
}

impl Policy {
    fn new(
        include_local_api: bool,
        mock_port: u16,
        asset_url: &str,
        site: &Url,
        api_url: &str,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        let assets = Url::parse(asset_url)?;
        let mut local = if include_local_api {
            format!(" http://localhost:{mock_port} http://127.0.0.1:{mock_port}")
        } else {
            String::new()
        };
        if let Ok(parsed_api) = Url::parse(api_url)
            && parsed_api.scheme() == "http"
            && let Some(host) = parsed_api.host_str()
            && matches!(host, "localhost" | "127.0.0.1")
        {
            let origin = parsed_api.origin().ascii_serialization();
            if !local.contains(&origin) {
                local.push(' ');
                local.push_str(&origin);
            }
        }
        let upgrade = if site.scheme() == "https" {
            " upgrade-insecure-requests;"
        } else {
            ""
        };
        let hashes = include_str!("../dist/csp-hashes.txt");
        let build_csp = |script_src: &str| {
            format!(
            "default-src 'self'; script-src {script_src}; \
             script-src-attr 'none'; worker-src 'self' blob:; \
             style-src 'self' 'unsafe-inline' data: https:; img-src 'self' blob: data: https:{local}; \
             font-src 'self' data: https:; media-src 'self' blob: data: https://api.animesice.app \
             https://api.dev.animesice.app https://cdn-sv01.maximaimg.online https://*.maximaimg.online{local}; \
             connect-src 'self' https: wss://api.animesice.app{local}; frame-src 'self' https:{local}; \
             object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self';{upgrade}"
        ).parse::<HeaderValue>()
        };
        let strict_public = build_csp(&format!(
            "'self' {hashes} https://challenges.cloudflare.com https://abscloud.org https://bauval.org https://pagead2.googlesyndication.com https://fundingchoicesmessages.google.com"
        ))?;
        let enforce_strict_public = env::var("STRICT_PUBLIC_CSP")
            .ok()
            .is_some_and(|v| v.trim().eq_ignore_ascii_case("true"));
        let (csp, csp_report_only) = if enforce_strict_public {
            (strict_public, None)
        } else {
            // Rollout seguro (Auditoria §4): mantém CSP pública em enforce sem
            // 'unsafe-eval' para não quebrar scripts dinâmicos de AdSense/Adsterra,
            // enquanto reporta violações da lista estrita em Report-Only.
            (
                build_csp("'self' 'unsafe-inline' https:")?,
                Some(strict_public),
            )
        };
        Ok(Self {
            site: site.origin().ascii_serialization(),
            asset_host: assets
                .host_str()
                .filter(|host| Some(*host) != site.host_str())
                .map(str::to_owned),
            csp,
            csp_report_only,
            admin_csp: build_csp(&format!(
                "'self' {hashes} https://challenges.cloudflare.com"
            ))?,
            editor_csp: build_csp(&format!(
                "'self' {hashes} https://challenges.cloudflare.com 'unsafe-eval'"
            ))?,
        })
    }

    fn redirect(&self, request: &Request) -> Option<Redirect> {
        let uri = request.uri();
        let path = uri.path();
        let host = request
            .headers()
            .get(header::HOST)
            .and_then(|h| h.to_str().ok()?.parse::<Authority>().ok());
        if let (Some(asset), Some(host)) = (&self.asset_host, host)
            && host.host().eq_ignore_ascii_case(asset)
            && ![
                "/chunks/",
                "/assets/",
                "/icons/",
                "/images/",
                "/fonts/",
                "/api/",
                "/favicon.ico",
            ]
            .iter()
            .any(|p| path.starts_with(p))
        {
            return Some(Redirect::permanent(&format!(
                "{}{}",
                self.site,
                uri.path_and_query()?
            )));
        }
        let target = normalized_path(uri)?;
        Some(Redirect::permanent(&target))
    }
}

fn normalized_path(uri: &Uri) -> Option<String> {
    static SEASON: LazyLock<Option<Regex>> = LazyLock::new(|| {
        Regex::new(r"^/animes/([^/]+?)-(?:([0-9]+)(?:st|nd|rd|th)-season|season-([0-9]+))(-dublado)?(/.*)?$").ok()
    });
    let path = uri.path();
    if path.starts_with("//") || path.contains('\\') {
        return None;
    }
    let mut target = if let Some(parts) = SEASON.as_ref().and_then(|re| re.captures(path)) {
        let mut target = String::new();
        parts.expand("/animes/$1-$2$3$4$5", &mut target);
        target
    } else if path != "/" && path.ends_with('/') {
        path.trim_end_matches('/').to_owned()
    } else {
        return None;
    };
    if let Some(query) = uri.query() {
        target.push('?');
        target.push_str(query);
    }
    Some(target)
}

async fn policy(State(policy): State<Policy>, request: Request, next: Next) -> Response {
    let start = Instant::now();
    let method = request.method().clone();
    let route = request.extensions().get::<MatchedPath>().cloned();
    let req_path = request.uri().path();
    let admin = req_path == "/admin" || req_path.starts_with("/admin/");
    let editor = req_path == "/admin/gacha/animacao";
    let is_manifest = req_path.ends_with(".webmanifest");
    let immutable = !is_manifest
        && ["/chunks/", "/icons/", "/images/", "/assets/", "/fonts/"]
            .iter()
            .any(|prefix| req_path.starts_with(prefix));
    let mut response = match policy.redirect(&request) {
        Some(redirect) => redirect.into_response(),
        None => next.run(request).await,
    };
    let status = response.status();
    let headers = response.headers_mut();
    let (csp, report_only) = if editor && status.is_success() {
        (policy.editor_csp, None)
    } else if admin {
        (policy.admin_csp, None)
    } else {
        (policy.csp, policy.csp_report_only)
    };
    headers.insert(header::CONTENT_SECURITY_POLICY, csp);
    if let Some(ro) = report_only {
        headers.insert(header::CONTENT_SECURITY_POLICY_REPORT_ONLY, ro);
    }
    if policy.site.starts_with("https://") {
        headers.insert(
            header::STRICT_TRANSPORT_SECURITY,
            HeaderValue::from_static("max-age=31536000"),
        );
    }
    for (name, value) in [
        ("x-frame-options", "SAMEORIGIN"),
        ("x-content-type-options", "nosniff"),
        ("referrer-policy", "strict-origin-when-cross-origin"),
        (
            "permissions-policy",
            "camera=(), microphone=(), geolocation=()",
        ),
        ("cross-origin-opener-policy", "same-origin-allow-popups"),
    ] {
        headers.insert(name, HeaderValue::from_static(value));
    }
    if status.is_client_error() || status.is_server_error() {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    } else if is_manifest && status.is_success() {
        headers
            .entry(header::CACHE_CONTROL)
            .or_insert(HeaderValue::from_static("public, max-age=3600"));
    } else if immutable && status.is_success() {
        headers
            .entry(header::CACHE_CONTROL)
            .or_insert(HeaderValue::from_static(
                "public, max-age=31536000, immutable",
            ));
    }
    tracing::info!(%method, route = route.as_ref().map_or("page", MatchedPath::as_str),
        status = status.as_u16(), elapsed_ms = start.elapsed().as_millis() as u64);
    response
}

fn escape_attr(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '"' => out.push_str("&quot;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
    }
    out
}

fn extract_props_view(html: &str) -> Option<String> {
    const MARKER: &str = r#"id="props">"#;
    let after = html.split_once(MARKER)?.1;
    let json = after.split_once("</script>")?.0;
    serde_json::from_str::<PropsView>(json).ok().map(|p| p.view)
}

fn replace_bootstrap_script(html: &str, entry_src: &str) -> String {
    const PREFIX: &str = r#"<script defer src="/assets/rustjx-v1-"#;
    const SUFFIX: &str = r#".js"></script>"#;
    if let Some(start) = html.find(PREFIX)
        && let Some(rel_end) = html[start..].find(SUFFIX)
    {
        let end = start + rel_end + SUFFIX.len();
        let mut out = String::with_capacity(html.len() + entry_src.len());
        out.push_str(&html[..start]);
        out.push_str(r#"<script type="module" src=""#);
        out.push_str(&escape_attr(entry_src));
        out.push_str(r#""></script>"#);
        out.push_str(&html[end..]);
        return out;
    }
    html.to_owned()
}

fn hoist_stylesheet_link(html: &str) -> (String, String) {
    const PREFIX: &str = r#"<link rel="stylesheet" href="/assets/rustjx-v1-"#;
    const SUFFIX: &str = r#".css">"#;
    if let Some(start) = html.find(PREFIX)
        && let Some(rel_end) = html[start..].find(SUFFIX)
    {
        let end = start + rel_end + SUFFIX.len();
        let link = html[start..end].to_owned();
        let mut out = String::with_capacity(html.len() - link.len());
        out.push_str(&html[..start]);
        out.push_str(&html[end..]);
        return (out, link);
    }
    (html.to_owned(), String::new())
}

// O HTML do RustJX já está completo aqui. Os scripts de bootstrap e CSS precisam preceder a hidratação.
async fn document(request: Request, next: Next) -> Result<Response, StatusCode> {
    let head = request.method() == Method::HEAD;
    let response = next.run(request).await;
    if head
        || !response
            .headers()
            .get(header::CONTENT_TYPE)
            .is_some_and(|value| value.as_bytes().starts_with(b"text/html"))
    {
        return Ok(response);
    }
    let (mut parts, body) = response.into_parts();
    let bytes = to_bytes(body, 32 * 1024 * 1024)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let html = std::str::from_utf8(&bytes).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let view = extract_props_view(html);
    let (html_without_css, stylesheet_link) = hoist_stylesheet_link(html);
    let mut head_injection = String::from("initial-scale=1, viewport-fit=cover\">");
    head_injection.push_str(&stylesheet_link);
    head_injection.push_str(include_str!("../dist/head.html"));
    if let Some(view) = view.as_deref()
        && let Some(chunks) = CHUNK_MANIFEST.views.get(view)
    {
        for chunk in chunks {
            if chunk == &CHUNK_MANIFEST.entry {
                continue;
            }
            head_injection.push_str(r#"<link rel="modulepreload" href=""#);
            head_injection.push_str(&escape_attr(chunk));
            head_injection.push_str(r#"">"#);
        }
    }
    let html = html_without_css.replacen("initial-scale=1\">", &head_injection, 1);
    let html = replace_bootstrap_script(&html, &CHUNK_MANIFEST.entry);
    parts.headers.remove(header::CONTENT_LENGTH);
    Ok(Response::from_parts(parts, Body::from(html)))
}

fn build_router(
    site_override: Option<&str>,
    api_override: Option<&str>,
) -> Result<(Router, rustjx::Revalidator), Box<dyn std::error::Error>> {
    let config: PublicConfig = serde_json::from_str(include_str!("../dist/public.json"))?;
    let raw_site = site_override
        .map(str::to_owned)
        .or_else(|| {
            non_empty_env(&[
                "PUBLIC_SITE_URL",
                "RUSTJX_PUBLIC_URL",
                "NEXT_PUBLIC_SITE_URL",
            ])
        })
        .unwrap_or(config.public_site_url);
    let mut site = Url::parse(&raw_site)?;
    if site.host_str() == Some("www.animesice.app") {
        site.set_host(Some("animesice.app"))?;
    }
    let local = env::var("LOCAL_API_PROXY").as_deref() == Ok("1");
    let api = api_override
        .map(str::to_owned)
        .or_else(|| non_empty_env(&["API_URL", "PUBLIC_API_URL", "NEXT_PUBLIC_API_URL"]))
        .unwrap_or_else(|| {
            if local {
                "http://api:3000/api".into()
            } else {
                config.public_api_url
            }
        });
    let include_local_api =
        non_empty_env(&["INCLUDE_LOCAL_API"]).unwrap_or(config.include_local_api) == "1" || local;
    let mock_port = non_empty_env(&["MOCK_BACKEND_PORT"])
        .unwrap_or(config.mock_backend_port)
        .parse::<u16>()?;
    let fast_shell = non_empty_env(&["EPISODE_FAST_SHELL_ENABLED"])
        .unwrap_or(config.episode_fast_shell_enabled)
        == "true";

    let policy_state = Policy::new(
        include_local_api,
        mock_port,
        &config.public_asset_url,
        &site,
        &api,
    )?;
    let backend = Backend::new(&api, policy_state.site.clone())?;

    if let Err(msg) = ICU_INIT.get_or_init(|| {
        v8::icu::set_common_data_78(deno_core_icudata::ICU_DATA)
            .map_err(|_| "Falha ao inicializar ICU")
    }) {
        return Err((*msg).into());
    }
    let workers = std::thread::available_parallelism().map_or(1, |n| n.get().min(8));
    let mut app = App::new("pt-BR", ASSETS)
        .with_v8_snapshot_workers(workers)?
        .page_concurrency(workers * 8)
        .page_queue(128, Duration::from_secs(5));
    for route in ASSETS.pages {
        app = app.page(route, pages::render);
    }
    for &(from, to) in REDIRECTS {
        app = app.redirect(from, to, RedirectKind::Permanent);
    }
    let revalidator = app.revalidator();
    let pages = app
        .try_into_router(site)?
        .layer(middleware::from_fn(document));
    let mut router = api::router().merge(seo::router()).merge(images::router());
    if local {
        router = router.route("/api/{*path}", any(backend::proxy));
    }
    let router = router
        .route("/healthz", get(|| async { "ok" }))
        .nest_service("/chunks", ServeDir::new("dist/chunks"))
        .fallback_service(
            ServeDir::new("public")
                .append_index_html_on_directories(false)
                .fallback(pages),
        )
        .layer(Extension(backend))
        .layer(Extension(PageConfig { fast_shell }))
        .layer(Extension(revalidator.clone()))
        .layer(CompressionLayer::new().quality(CompressionLevel::Fastest))
        .layer(CatchPanicLayer::new())
        .layer(middleware::from_fn_with_state(policy_state, policy))
        .layer(CatchPanicLayer::new());
    Ok((router, revalidator))
}

fn router() -> Result<(Router, rustjx::Revalidator), Box<dyn std::error::Error>> {
    build_router(None, None)
}

async fn run_healthcheck() -> bool {
    let port = non_empty_env(&["PORT"]).unwrap_or_else(|| "3000".into());
    let url = format!("http://127.0.0.1:{port}/healthz");
    let Ok(client) = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
    else {
        return false;
    };
    let Ok(response) = client.get(url).send().await else {
        return false;
    };
    response.status() == StatusCode::OK
        && response.text().await.is_ok_and(|body| body.trim() == "ok")
}

async fn run_server() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .json()
        .with_target(false)
        .with_writer(|| SilentBrokenPipeStdout)
        .init();
    let (router, revalidator) = router()?;
    let address = env::var("RUSTJX_ADDR").unwrap_or_else(|_| {
        let host = non_empty_env(&["BIND_ADDR"])
            .or_else(|| non_empty_env(&["HOST"]).filter(|h| h.parse::<IpAddr>().is_ok()))
            .unwrap_or_else(|| "127.0.0.1".into());
        let port = non_empty_env(&["PORT"]).unwrap_or_else(|| "3000".into());
        format!("{host}:{port}")
    });
    let listener = tokio::net::TcpListener::bind(address).await?;
    tracing::info!(address = %listener.local_addr()?, "AnimesIce RustJX");
    let listener = listener.tap_io(|tcp_stream| {
        let _ = tcp_stream.set_nodelay(true);
    });
    #[cfg(unix)]
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    let (stop, stopped) = tokio::sync::oneshot::channel();
    let server = axum::serve(
        listener,
        router.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async move {
        #[cfg(unix)]
        tokio::select! { _ = tokio::signal::ctrl_c() => {}, _ = term.recv() => {} }
        #[cfg(not(unix))]
        let _ = tokio::signal::ctrl_c().await;
        revalidator.close_streams();
        let _ = stop.send(());
    })
    .into_future();
    tokio::select! {
        result = server => result?,
        _ = async { let _ = stopped.await; tokio::time::sleep(Duration::from_secs(30)).await } => {
            return Err("Prazo de encerramento excedido".into());
        }
    }
    Ok(())
}

#[tokio::main]
async fn main() -> ExitCode {
    if env::args().nth(1).as_deref() == Some("--healthcheck") {
        return if run_healthcheck().await {
            ExitCode::SUCCESS
        } else {
            ExitCode::FAILURE
        };
    }
    if let Err(err) = run_server().await {
        eprintln!("{err}");
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Json, Router, body::to_bytes, extract::Query, routing::get as axum_get};
    use serde_json::json;
    use tokio::net::TcpListener;
    use tower::ServiceExt;

    async fn spawn_mock_api() -> SocketAddr {
        let app = Router::new()
            .route("/api/anime/trending", axum_get(|| async {
                Json(json!([{
                    "id": "a1", "slug": "teste", "title": "Anime Teste",
                    "coverImage": "/images/logo.png", "status": "LANCAMENTO",
                    "audio": "LEGENDADO", "rating": 9.1
                }]))
            }))
            .route("/api/anime", axum_get(|| async {
                Json(json!({
                    "data": [{ "id": "a1", "slug": "teste", "title": "Anime Teste", "status": "LANCAMENTO", "audio": "LEGENDADO" }],
                    "meta": { "total": 1, "page": 1, "limit": 24, "totalPages": 1 }
                }))
            }))
            .route("/api/anime/top", axum_get(|| async {
                Json(json!([{ "id": "a1", "slug": "teste", "title": "Anime Teste", "status": "LANCAMENTO", "audio": "LEGENDADO" }]))
            }))
            .route("/api/anime/random", axum_get(|| async {
                Json(json!({ "id": "a1", "slug": "teste", "title": "Anime Teste" }))
            }))
            .route("/api/anime/calendar/myanimelist", axum_get(|| async {
                Json(json!({ "season": "WINTER", "year": 2026, "byDay": [] }))
            }))
            .route("/api/episode/latest", axum_get(|| async { Json(json!([])) }))
            .route("/api/anime/recently-added", axum_get(|| async { Json(json!([])) }))
            .route("/api/social/feed", axum_get(|| async {
                Json(json!({ "data": [], "meta": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 } }))
            }))
            .route("/api/mangas", axum_get(|| async {
                Json(json!({
                    "items": [{
                        "slug": "demo", "title": "Mangá Demo", "alternativeTitles": [],
                        "synopsis": "Sinopse", "author": "Autor", "artist": null,
                        "genres": ["Ação"], "languages": ["pt-BR"], "status": "ONGOING",
                        "coverUrl": null, "updatedAt": "2026-12-01T00:00:00.000Z"
                    }],
                    "total": 1, "page": 1, "pageSize": 24, "genres": ["Ação"], "languages": ["pt-BR"]
                }))
            }))
            .route("/api/mangas/latest-chapters", axum_get(|| async { Json(json!([])) }))
            .route("/api/mangas/{slug}", axum_get(|axum::extract::Path(slug): axum::extract::Path<String>| async move {
                if slug == "missing" {
                    return (StatusCode::NOT_FOUND, Json(json!({ "message": "not found" }))).into_response();
                }
                Json(json!({
                    "slug": slug, "title": "Mangá Demo", "alternativeTitles": [],
                    "synopsis": "Sinopse", "author": "Autor", "artist": null,
                    "genres": ["Ação"], "languages": ["pt-BR"], "status": "ONGOING",
                    "coverUrl": null, "updatedAt": "2026-12-01T00:00:00.000Z", "chapters": []
                })).into_response()
            }))
            .route("/api/genre", axum_get(|| async {
                Json(json!([{ "id": "g1", "slug": "acao", "name": "Ação", "_count": { "animes": 1 } }]))
            }))
            .route("/api/genre/{slug}/animes", axum_get(|axum::extract::Path(slug): axum::extract::Path<String>| async move {
                if slug == "missing" {
                    return (StatusCode::NOT_FOUND, Json(json!({ "message": "not found" }))).into_response();
                }
                Json(json!({
                    "genre": { "id": "g1", "slug": slug, "name": "Ação" },
                    "data": [{ "id": "a1", "slug": "teste", "title": "Anime Teste", "status": "LANCAMENTO", "audio": "LEGENDADO" }],
                    "meta": { "total": 1, "page": 1, "limit": 24, "totalPages": 1 }
                })).into_response()
            }))
            .route("/api/anime/{slug}", axum_get(|axum::extract::Path(slug): axum::extract::Path<String>| async move {
                if slug == "missing" {
                    return (StatusCode::NOT_FOUND, Json(json!({ "message": "not found" }))).into_response();
                }
                Json(json!({
                    "id": "a1", "slug": slug, "title": "Anime Teste", "synopsis": "Sinopse",
                    "status": "LANCAMENTO", "audio": "LEGENDADO", "year": 2026, "rating": 9.1,
                    "genres": [{ "id": "g1", "slug": "acao", "name": "Ação" }],
                    "episodes": [{ "id": "e1", "number": 1, "title": "Ep 1" }]
                })).into_response()
            }))
            .route("/api/anime/{slug}/related", axum_get(|| async { Json(json!([])) }))
            .route("/api/recommendation/similar/{slug}", axum_get(|| async { Json(json!([])) }))
            .route("/api/episode/{slug}/{num}", axum_get(|axum::extract::Path((slug, num)): axum::extract::Path<(String, u64)>| async move {
                Json(json!({
                    "id": "e1", "number": num, "title": format!("Episódio {num}"),
                    "duration": "24 min", "views": 10, "createdAt": "2026-12-01T00:00:00.000Z",
                    "anime": {
                        "id": "a1", "slug": slug, "title": "Anime Teste", "synopsis": "Sinopse",
                        "status": "LANCAMENTO", "audio": "LEGENDADO", "genres": []
                    }
                }))
            }))
            .route("/api/stream/source/async", axum_get(|Query(q): Query<std::collections::HashMap<String, String>>| async move {
                if q.get("anime").map(String::as_str) == Some("slow") {
                    return (StatusCode::ACCEPTED, Json(json!({ "jobId": "job-1", "status": "pending" }))).into_response();
                }
                Json(json!({ "src": "https://video.example/ep.m3u8" })).into_response()
            }))
            .route("/api/user/me", axum_get(|headers: axum::http::HeaderMap| async move {
                let cookie = headers.get(header::COOKIE).and_then(|v| v.to_str().ok()).unwrap_or("");
                if cookie.contains("admin_ok") {
                    return Json(json!({ "id": "u1", "role": "ADMIN" })).into_response();
                }
                (StatusCode::UNAUTHORIZED, Json(json!({ "message": "Unauthorized" }))).into_response()
            }));
        serve_api(app).await
    }

    async fn serve_api(app: Router) -> SocketAddr {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        addr
    }

    #[tokio::test]
    async fn partial_pages_and_loader_errors_are_not_shared() {
        let addr = serve_api(Router::new()
            .route("/api/anime/trending", get(|| async { Json(json!([])) }))
            .route("/api/anime/parcial", get(|| async {
                Json(json!({"id":"a1", "title":"Anime Parcial", "slug":"parcial", "status":"LANCAMENTO"}))
            }))
            .fallback(|| async { StatusCode::BAD_REQUEST })).await;
        let (app, _) = build_router(
            Some("https://animesice.app"),
            Some(&format!("http://{addr}/api")),
        )
        .unwrap();
        for accept in ["text/html", "application/vnd.rustjx.page+json"] {
            for path in [
                "/inicio",
                "/animes/parcial",
                "/blog",
                "/blog/melhores-animes-2026",
            ] {
                let req = axum::http::Request::builder()
                    .uri(path)
                    .header(header::ACCEPT, accept)
                    .body(Body::empty())
                    .unwrap();
                let res = app.clone().oneshot(req).await.unwrap();
                assert_eq!(res.status(), StatusCode::OK, "{path}");
                assert!(
                    res.headers()[header::CACHE_CONTROL]
                        .to_str()
                        .unwrap()
                        .contains("no-store"),
                    "{path}"
                );
                if accept != "text/html" {
                    let data: serde_json::Value = serde_json::from_slice(
                        &to_bytes(res.into_body(), 1024 * 1024).await.unwrap(),
                    )
                    .unwrap();
                    assert_eq!(data["sessionIndependent"], false, "{path}");
                }
            }
            for path in [
                "/animes/falha",
                "/animes/falha/1",
                "/generos/falha",
                "/mangas/falha",
            ] {
                let req = axum::http::Request::builder()
                    .uri(path)
                    .header(header::ACCEPT, accept)
                    .body(Body::empty())
                    .unwrap();
                let res = app.clone().oneshot(req).await.unwrap();
                assert_eq!(res.status(), StatusCode::BAD_GATEWAY, "{path}");
                assert_eq!(res.headers()[header::CACHE_CONTROL], "no-store");
                let body = to_bytes(res.into_body(), 1024 * 1024).await.unwrap();
                if accept == "text/html" {
                    assert!(
                        std::str::from_utf8(&body)
                            .unwrap()
                            .contains("Tentar novamente"),
                        "{path}"
                    );
                } else {
                    let data: serde_json::Value = serde_json::from_slice(&body).unwrap();
                    assert!(data["props"]["loadError"].is_string(), "{path}");
                }
            }
        }
    }

    #[tokio::test]
    async fn integration_ssr_navigation_redirects_seo_and_security() {
        let addr = spawn_mock_api().await;
        let (app, _revalidator) = build_router(
            Some("https://animesice.app"),
            Some(&format!("http://{addr}/api")),
        )
        .expect("build_router with V8 snapshot");

        // 1. SSR across key public and dynamic pages + security headers
        for (uri, needle) in [
            ("/", "Anime Teste"),
            ("/inicio", "Sua próxima história começa aqui."),
            ("/animes", "Anime Teste"),
            ("/animes/teste", "Anime Teste"),
            ("/animes/teste/1", "Anime Teste"),
            ("/buscar?q=teste", "Anime Teste"),
            ("/calendario", "Calendário"),
            ("/generos", "Ação"),
            ("/generos/acao", "Anime Teste"),
            ("/top", "Anime Teste"),
            ("/comunidade/feed", "Feed"),
            ("/mangas", "Mangá Demo"),
            ("/mangas/demo", "Mangá Demo"),
            ("/blog", "AnimesIce"),
            ("/blog/melhores-animes-2026", "<time"),
        ] {
            let res = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .uri(uri)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK, "expected 200 for {uri}");
            if matches!(uri, "/inicio" | "/animes/teste") {
                assert!(
                    res.headers()[header::CACHE_CONTROL]
                        .to_str()
                        .unwrap()
                        .starts_with("public,"),
                    "{uri}"
                );
            }
            assert_eq!(
                res.headers()[header::STRICT_TRANSPORT_SECURITY],
                "max-age=31536000"
            );
            let csp = res.headers()[header::CONTENT_SECURITY_POLICY]
                .to_str()
                .unwrap();
            assert!(!csp.contains("'unsafe-eval'"));
            let ro_csp = res.headers()[header::CONTENT_SECURITY_POLICY_REPORT_ONLY]
                .to_str()
                .unwrap();
            let scripts = ro_csp
                .split("script-src ")
                .nth(1)
                .unwrap()
                .split(';')
                .next()
                .unwrap();
            assert_eq!(scripts.matches("'sha256-").count(), 2);
            assert!(!scripts.contains("'unsafe-inline'") && !scripts.contains("'unsafe-eval'"));
            assert!(!scripts.split_whitespace().any(|source| source == "https:"));
            for provider in [
                "challenges.cloudflare.com",
                "abscloud.org",
                "bauval.org",
                "pagead2.googlesyndication.com",
            ] {
                assert!(scripts.contains(provider));
            }
            assert_eq!(res.headers()["x-frame-options"], "SAMEORIGIN");
            assert_eq!(res.headers()["x-content-type-options"], "nosniff");
            assert_eq!(
                res.headers()["referrer-policy"],
                "strict-origin-when-cross-origin"
            );
            let body = String::from_utf8(
                to_bytes(res.into_body(), 4 * 1024 * 1024)
                    .await
                    .unwrap()
                    .to_vec(),
            )
            .unwrap();
            assert!(body.contains(needle), "missing {needle} in {uri}");
            assert!(body.contains("ANIMESICE_CHUNK_RECOVERY_EXHAUSTED"));
            assert!(body.contains("rel=\"modulepreload\""));
            assert!(
                body.contains(&format!(
                    r#"<script type="module" src="{}"></script>"#,
                    CHUNK_MANIFEST.entry
                )),
                "missing module entrypoint in {uri}"
            );
            assert!(
                !body.contains(r#"<script defer src="/assets/rustjx-v1-"#),
                "unexpected legacy bootstrap script in {uri}"
            );
            if uri == "/animes/teste" {
                for chunk in &CHUNK_MANIFEST.views["/animes/{slug}"] {
                    assert!(
                        body.contains(&format!(r#"rel="modulepreload" href="{chunk}""#)),
                        "missing route preload {chunk}"
                    );
                }
            }
        }

        // 2. Client SPA JSON payload (Accept: application/vnd.rustjx.page+json)
        let nav = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/animes/teste")
                    .header(header::ACCEPT, "application/vnd.rustjx.page+json")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(nav.status(), StatusCode::OK);
        assert!(
            nav.headers()[header::CONTENT_TYPE]
                .to_str()
                .unwrap()
                .starts_with("application/vnd.rustjx.page+json")
        );
        let nav_json: serde_json::Value =
            serde_json::from_slice(&to_bytes(nav.into_body(), 1024 * 1024).await.unwrap()).unwrap();
        assert_eq!(nav_json["view"], "/animes/{slug}");
        assert_eq!(nav_json["props"]["data"]["anime"]["title"], "Anime Teste");
        assert!(nav_json["head"].as_str().unwrap().contains("Anime Teste"));

        // 3. Real 404s + no-store (unknown route, missing anime/genre/manga/blog)
        for missing_uri in [
            "/rota-inexistente-xyz",
            "/animes/missing",
            "/generos/missing",
            "/mangas/missing",
            "/blog/missing",
        ] {
            let res = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .uri(missing_uri)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(
                res.status(),
                StatusCode::NOT_FOUND,
                "expected 404 for {missing_uri}"
            );
            assert_eq!(res.headers()[header::CACHE_CONTROL], "no-store");
            assert!(
                res.headers()
                    .contains_key(header::STRICT_TRANSPORT_SECURITY)
            );
            assert!(
                !res.headers()[header::CONTENT_SECURITY_POLICY]
                    .to_str()
                    .unwrap()
                    .contains("'unsafe-eval'")
            );
        }

        // 4. Permanent 308 & temporary 307 redirects
        for (from, expected_status, expected_loc) in [
            ("/login", StatusCode::PERMANENT_REDIRECT, "/entrar"),
            (
                "/users/foo",
                StatusCode::PERMANENT_REDIRECT,
                "/usuarios/foo",
            ),
            (
                "/perfil/123",
                StatusCode::PERMANENT_REDIRECT,
                "/usuarios/123",
            ),
            (
                "/animes/foo-2nd-season?ep=1",
                StatusCode::PERMANENT_REDIRECT,
                "/animes/foo-2?ep=1",
            ),
            (
                "/animes/?page=2",
                StatusCode::PERMANENT_REDIRECT,
                "/animes?page=2",
            ),
            (
                "/animes?page=99",
                StatusCode::TEMPORARY_REDIRECT,
                "/animes?page=1",
            ),
        ] {
            let res = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .uri(from)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(
                res.status(),
                expected_status,
                "unexpected status for {from}"
            );
            assert_eq!(
                res.headers()[header::LOCATION],
                expected_loc,
                "unexpected location for {from}"
            );
            assert!(
                res.headers()
                    .contains_key(header::STRICT_TRANSPORT_SECURITY)
            );
        }

        // Asset host canonical redirect for non-asset routes
        let asset_req = axum::http::Request::builder()
            .uri("/inicio?ref=1")
            .header(header::HOST, "animesice.vercel.app")
            .body(Body::empty())
            .unwrap();
        let asset_res = app.clone().oneshot(asset_req).await.unwrap();
        assert_eq!(asset_res.status(), StatusCode::PERMANENT_REDIRECT);
        assert_eq!(
            asset_res.headers()[header::LOCATION],
            "https://animesice.app/inicio?ref=1"
        );

        // 5. Health, SEO feeds, OpenGraph PNG, image optimizer, stream-source, and admin auth/CSRF
        let health = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/healthz")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(health.status(), StatusCode::OK);

        for (seo_uri, ctype_prefix, needle) in [
            (
                "/robots.txt",
                "text/plain",
                "Sitemap: https://animesice.app/sitemap.xml",
            ),
            (
                "/sitemap.xml",
                "application/xml",
                "https://animesice.app/animes/teste",
            ),
            ("/blog/rss", "application/rss+xml", "AnimesIce Blog"),
        ] {
            let res = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .uri(seo_uri)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK, "expected 200 for {seo_uri}");
            assert!(
                res.headers()[header::CONTENT_TYPE]
                    .to_str()
                    .unwrap()
                    .starts_with(ctype_prefix)
            );
            let text = String::from_utf8(
                to_bytes(res.into_body(), 1024 * 1024)
                    .await
                    .unwrap()
                    .to_vec(),
            )
            .unwrap();
            assert!(text.contains(needle), "missing {needle} in {seo_uri}");
        }

        let og = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/animes/teste/opengraph-image")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(og.status(), StatusCode::OK);
        assert_eq!(og.headers()[header::CONTENT_TYPE], "image/png");
        let og_bytes = to_bytes(og.into_body(), 2 * 1024 * 1024).await.unwrap();
        assert!(og_bytes.starts_with(b"\x89PNG\r\n\x1a\n"));

        let unauth_reval = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/admin/revalidate")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(unauth_reval.status(), StatusCode::UNAUTHORIZED);

        let csrf_reval = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/admin/revalidate")
                    .header(header::COOKIE, "admin_ok=1")
                    .header(header::ORIGIN, "https://evil.test")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(csrf_reval.status(), StatusCode::FORBIDDEN);

        let ok_reval = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .method("POST")
                    .uri("/api/admin/revalidate")
                    .header(header::COOKIE, "admin_ok=1")
                    .header(header::ORIGIN, "https://animesice.app")
                    .header("sec-fetch-site", "same-origin")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(ok_reval.status(), StatusCode::OK);

        // Ensure private/admin pages are never publicly cached
        for path in [
            "/admin/gacha/animacao?tab=codigo",
            "/admin/gacha",
            "/admin/gacha/animacao/extra",
        ] {
            let res = app
                .clone()
                .oneshot(
                    axum::http::Request::builder()
                        .uri(path)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            let csp = res.headers()[header::CONTENT_SECURITY_POLICY]
                .to_str()
                .unwrap();
            assert_eq!(
                csp.contains("'unsafe-eval'"),
                path.ends_with("?tab=codigo"),
                "{path}"
            );
            assert!(!csp.contains("abscloud.org") && !csp.contains("googlesyndication.com"));
        }
        let admin_res = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/admin")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(admin_res.status(), StatusCode::OK);
        assert_eq!(
            admin_res.headers()[header::CACHE_CONTROL],
            "private, no-store"
        );

        let manifest_policy = Policy::new(
            false,
            0,
            "https://animesice.app",
            &Url::parse("https://animesice.app").unwrap(),
            "https://api.animesice.app/api",
        )
        .unwrap();
        let manifest_app = Router::new()
            .route(
                "/icons/site.webmanifest",
                get(|| async { (StatusCode::OK, "{}") }),
            )
            .layer(middleware::from_fn_with_state(manifest_policy, policy));
        let manifest_res = manifest_app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/icons/site.webmanifest")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(manifest_res.status(), StatusCode::OK);
        assert_eq!(
            manifest_res.headers()[header::CACHE_CONTROL],
            "public, max-age=3600"
        );
    }
}
