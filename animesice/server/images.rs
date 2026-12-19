use crate::backend::Backend;
use axum::{
    Extension, Router,
    extract::RawQuery,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use image::{
    DynamicImage, ImageFormat, ImageReader, Limits,
    codecs::{jpeg::JpegEncoder, png::PngEncoder},
    imageops::FilterType,
};
use std::{
    collections::{HashMap, VecDeque},
    io::Cursor,
    path::{Path, PathBuf},
    sync::LazyLock,
};
use tokio::sync::{Mutex, Semaphore};
use url::Url;

const ALLOWED_WIDTHS: &[u32] = &[
    16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840,
];
const MAX_SOURCE_BYTES: usize = 10 * 1024 * 1024;
const MAX_CACHE_ENTRIES: usize = 64;
const MAX_CACHE_BYTES: usize = 16 * 1024 * 1024;
const LOCAL_PREFIXES: &[&str] = &["/images/", "/icons/", "/aeliana/", "/gacha/", "/portal/"];

static RESIZE_PERMITS: LazyLock<Semaphore> = LazyLock::new(|| Semaphore::new(6));
static IMAGE_CACHE: LazyLock<Mutex<ImageCache>> =
    LazyLock::new(|| Mutex::new(ImageCache::default()));

#[derive(Default)]
struct ImageCache {
    map: HashMap<(String, u32, u8), (&'static str, Vec<u8>)>,
    order: VecDeque<(String, u32, u8)>,
    total_bytes: usize,
}

impl ImageCache {
    fn get(&self, key: &(String, u32, u8)) -> Option<(&'static str, Vec<u8>)> {
        self.map.get(key).cloned()
    }

    fn insert(&mut self, key: (String, u32, u8), mime: &'static str, data: Vec<u8>) {
        if data.len() > 2 * 1024 * 1024 || self.map.contains_key(&key) {
            return;
        }
        while (self.map.len() >= MAX_CACHE_ENTRIES
            || self.total_bytes + data.len() > MAX_CACHE_BYTES)
            && !self.order.is_empty()
        {
            if let Some(old_key) = self.order.pop_front()
                && let Some((_, old_bytes)) = self.map.remove(&old_key)
            {
                self.total_bytes = self.total_bytes.saturating_sub(old_bytes.len());
            }
        }
        self.total_bytes += data.len();
        self.order.push_back(key.clone());
        self.map.insert(key, (mime, data));
    }
}

pub fn router() -> Router {
    Router::new().route("/api/image", get(optimize))
}

pub(crate) fn allowed_remote_image(url: &Url) -> bool {
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return false;
    }
    let Some(host) = url.host_str().map(str::to_ascii_lowercase) else {
        return false;
    };
    matches!(
        host.as_str(),
        "cdn.myanimelist.net"
            | "meusanimes.blog"
            | "svuaszdqsgztnetefcex.supabase.co"
            | "i.pinimg.com"
            | "pinterest.com"
            | "m.media-amazon.com"
            | "images-na.ssl-images-amazon.com"
            | "fliptru.com.br"
            | "i.imgur.com"
            | "cdn.discordapp.com"
            | "media.discordapp.net"
            | "uploads.mangadex.org"
    ) || host.ends_with(".myanimelist.net")
        || host.ends_with(".meusanimes.blog")
        || host.ends_with(".anilist.co")
        || host.ends_with(".pinimg.com")
        || host.ends_with(".pinterest.com")
        || host.ends_with(".media-amazon.com")
        || host.ends_with(".ssl-images-amazon.com")
        || host.ends_with(".fliptru.com.br")
        || host.ends_with(".imgur.com")
        || host.ends_with(".mangadex.org")
        || host.ends_with(".googleusercontent.com")
}

fn valid_local_image(raw: &str) -> Option<PathBuf> {
    if !LOCAL_PREFIXES.iter().any(|p| raw.starts_with(p))
        || raw.contains(['?', '#', '\\', '\0'])
        || raw.split('/').any(|seg| seg == ".." || seg == ".")
    {
        return None;
    }
    let ext = raw.rsplit_once('.')?.1.to_ascii_lowercase();
    if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp") {
        return None;
    }
    let rel = raw.trim_start_matches('/');
    let public_root = Path::new("public").canonicalize().ok()?;
    let target = public_root.join(rel).canonicalize().ok()?;
    target.starts_with(&public_root).then_some(target)
}

pub(crate) async fn fetch_remote_bytes(
    client: &reqwest::Client,
    url: Url,
    max_bytes: usize,
) -> Option<Vec<u8>> {
    let mut res = client
        .get(url)
        .timeout(std::time::Duration::from_secs(10))
        .header(header::ACCEPT, "image/webp,image/png,image/jpeg,image/*")
        .send()
        .await
        .ok()
        .filter(|r| r.status().is_success())?;
    let mime = res
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|s| {
            s.split(';')
                .next()
                .unwrap_or("")
                .trim()
                .to_ascii_lowercase()
        })
        .unwrap_or_default();
    if !mime.starts_with("image/") || mime == "image/svg+xml" {
        return None;
    }
    if res
        .content_length()
        .is_some_and(|len| len > max_bytes as u64)
    {
        return None;
    }
    let mut buf = Vec::new();
    while let Some(chunk) = res.chunk().await.ok()? {
        if buf.len() + chunk.len() > max_bytes {
            return None;
        }
        buf.extend_from_slice(&chunk);
    }
    (!buf.is_empty()).then_some(buf)
}

fn has_transparency(img: &DynamicImage) -> bool {
    if !img.color().has_alpha() {
        return false;
    }
    let rgba = img.to_rgba8();
    rgba.pixels().any(|p| p.0[3] < 255)
}

fn process_image(
    bytes: Vec<u8>,
    target_w: u32,
    quality: u8,
) -> Result<(&'static str, Vec<u8>), StatusCode> {
    let mut limits = Limits::default();
    limits.max_image_width = Some(8192);
    limits.max_image_height = Some(8192);
    limits.max_alloc = Some(64 * 1024 * 1024);

    let mut reader = ImageReader::new(Cursor::new(&bytes))
        .with_guessed_format()
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    reader.limits(limits);
    if matches!(reader.format(), None | Some(ImageFormat::Gif)) {
        return Err(StatusCode::UNSUPPORTED_MEDIA_TYPE);
    }
    let img = reader.decode().map_err(|_| StatusCode::BAD_GATEWAY)?;
    let resized = if img.width() > target_w {
        let target_h =
            ((img.height() as u64 * target_w as u64) / img.width().max(1) as u64).max(1) as u32;
        img.resize_exact(target_w, target_h, FilterType::Triangle)
    } else {
        img
    };

    let mut out = Vec::new();
    if has_transparency(&resized) {
        let encoder = PngEncoder::new(&mut out);
        resized
            .write_with_encoder(encoder)
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        Ok(("image/png", out))
    } else {
        let rgb = resized.to_rgb8();
        let encoder = JpegEncoder::new_with_quality(&mut out, quality);
        rgb.write_with_encoder(encoder)
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        Ok(("image/jpeg", out))
    }
}

fn err_response(status: StatusCode) -> Response {
    (status, [(header::CACHE_CONTROL, "no-store")]).into_response()
}

async fn optimize(Extension(backend): Extension<Backend>, raw: RawQuery) -> Response {
    let mut params = HashMap::new();
    for (k, v) in
        url::form_urlencoded::parse(raw.0.as_deref().unwrap_or("").as_bytes()).into_owned()
    {
        if params.insert(k, v).is_some() {
            return err_response(StatusCode::BAD_REQUEST);
        }
    }
    let Some(src) = params.get("url").map(String::as_str) else {
        return err_response(StatusCode::BAD_REQUEST);
    };
    let Some(width) = params
        .get("w")
        .and_then(|v| v.parse::<u32>().ok())
        .filter(|w| ALLOWED_WIDTHS.contains(w))
    else {
        return err_response(StatusCode::BAD_REQUEST);
    };
    let quality = match params.get("q") {
        Some(raw_q) => match raw_q.parse::<u8>() {
            Ok(q) if (1..=100).contains(&q) => q,
            _ => return err_response(StatusCode::BAD_REQUEST),
        },
        None => 80,
    };

    let key = (src.to_owned(), width, quality);
    if let Some((mime, data)) = IMAGE_CACHE.lock().await.get(&key) {
        return (
            [
                (header::CONTENT_TYPE, mime),
                (
                    header::CACHE_CONTROL,
                    "public, max-age=5184000, s-maxage=5184000, stale-while-revalidate=86400",
                ),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
                (header::VARY, "Accept"),
            ],
            data,
        )
            .into_response();
    }

    let source_bytes = if src.starts_with('/') {
        let Some(path) = valid_local_image(src) else {
            return err_response(StatusCode::BAD_REQUEST);
        };
        match tokio::fs::metadata(&path).await {
            Ok(meta) if meta.len() <= MAX_SOURCE_BYTES as u64 => match tokio::fs::read(&path).await
            {
                Ok(b) => b,
                Err(_) => return err_response(StatusCode::NOT_FOUND),
            },
            Ok(_) => return err_response(StatusCode::PAYLOAD_TOO_LARGE),
            Err(_) => return err_response(StatusCode::NOT_FOUND),
        }
    } else {
        let Ok(url) = Url::parse(src) else {
            return err_response(StatusCode::BAD_REQUEST);
        };
        if !allowed_remote_image(&url) {
            return err_response(StatusCode::FORBIDDEN);
        }
        let Some(bytes) = fetch_remote_bytes(&backend.client, url, MAX_SOURCE_BYTES).await else {
            return err_response(StatusCode::BAD_GATEWAY);
        };
        bytes
    };

    let Ok(_permit) = RESIZE_PERMITS.acquire().await else {
        return err_response(StatusCode::SERVICE_UNAVAILABLE);
    };
    let processed = match tokio::task::spawn_blocking(move || {
        process_image(source_bytes, width, quality)
    })
    .await
    {
        Ok(Ok(res)) => res,
        Ok(Err(status)) => return err_response(status),
        Err(_) => return err_response(StatusCode::INTERNAL_SERVER_ERROR),
    };

    let (mime, data) = processed;
    IMAGE_CACHE.lock().await.insert(key, mime, data.clone());
    (
        [
            (header::CONTENT_TYPE, mime),
            (
                header::CACHE_CONTROL,
                "public, max-age=5184000, s-maxage=5184000, stale-while-revalidate=86400",
            ),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            (header::VARY, "Accept"),
        ],
        data,
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::to_bytes;
    use tower::ServiceExt;

    #[test]
    fn remote_allowlist_blocks_ssrf_and_arbitrary_hosts() {
        for ok in [
            "https://cdn.myanimelist.net/images/anime/1/1l.jpg",
            "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/a.jpg",
            "https://uploads.mangadex.org/covers/a/b.jpg",
            "https://lh3.googleusercontent.com/abc",
        ] {
            assert!(
                allowed_remote_image(&Url::parse(ok).unwrap()),
                "expected allow for {ok}"
            );
        }
        for bad in [
            "http://cdn.myanimelist.net/a.jpg",
            "https://127.0.0.1/a.png",
            "https://169.254.169.254/latest/meta-data",
            "https://cdn.myanimelist.net:8443/a.jpg",
            "https://user@cdn.myanimelist.net/a.jpg",
            "https://myanimelist.net.evil.test/a.jpg",
        ] {
            assert!(
                !allowed_remote_image(&Url::parse(bad).unwrap()),
                "expected deny for {bad}"
            );
        }
    }

    #[test]
    fn rejects_path_traversal_and_non_asset_paths() {
        assert!(valid_local_image("/images/../package.json").is_none());
        assert!(valid_local_image("/images/logo.svg").is_none());
        assert!(valid_local_image("/etc/passwd").is_none());
    }

    #[tokio::test]
    async fn resizes_local_logo_and_rejects_bad_params() {
        let backend =
            Backend::new("http://127.0.0.1:3001/api", "http://localhost:3000".into()).unwrap();
        let app = router().layer(Extension(backend));

        let bad_w = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/image?url=/images/logo.png&w=123")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(bad_w.status(), StatusCode::BAD_REQUEST);
        assert_eq!(bad_w.headers()[header::CACHE_CONTROL], "no-store");

        let blocked = app
            .clone()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/image?url=https://127.0.0.1/a.png&w=64")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(blocked.status(), StatusCode::FORBIDDEN);

        let ok = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/image?url=/images/logo.png&w=64&q=80")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(ok.status(), StatusCode::OK);
        let mime = ok.headers()[header::CONTENT_TYPE]
            .to_str()
            .unwrap()
            .to_owned();
        assert!(mime == "image/png" || mime == "image/jpeg");
        let bytes = to_bytes(ok.into_body(), 1024 * 1024).await.unwrap();
        let decoded = image::load_from_memory(&bytes).unwrap();
        assert!(decoded.width() <= 64);
    }
}
