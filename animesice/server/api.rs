mod admin;
mod cover;
mod skip;

use crate::backend::{Backend, read_json};
use axum::{
    Extension, Json, Router,
    extract::RawQuery,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde_json::{Value, json};
use std::{collections::HashMap, time::Duration};

pub fn router() -> Router {
    Router::new()
        .route("/api/stream-source", get(stream))
        .route("/api/anime-cover/{slug}", get(cover::get))
        .route(
            "/api/skip-times",
            get(skip::get).with_state(skip::State::new()),
        )
        .route("/api/admin/revalidate", post(admin::revalidate))
        .route("/api/blog/revalidate", post(admin::revalidate))
        .route(
            "/api/admin/gacha/anim-source",
            get(admin::read).put(admin::write),
        )
}

fn query(raw: RawQuery) -> Option<HashMap<String, String>> {
    let mut params = HashMap::new();
    for (name, value) in url::form_urlencoded::parse(raw.0.as_deref()?.as_bytes()).into_owned() {
        if params.insert(name, value).is_some() {
            return None;
        }
    }
    Some(params)
}

fn valid_slug(slug: &str) -> bool {
    slug.split('-').all(|part| {
        !part.is_empty()
            && part
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
    })
}

fn json_response(status: StatusCode, value: Value, cache: &'static str) -> Response {
    (status, [(header::CACHE_CONTROL, cache)], Json(value)).into_response()
}

fn error(status: StatusCode, message: &str) -> Response {
    json_response(status, json!({ "message": message }), "no-store")
}

fn cross_origin(headers: &HeaderMap, site: &str) -> bool {
    headers
        .get(header::ORIGIN)
        .is_some_and(|origin| origin != site)
        || headers
            .get("sec-fetch-site")
            .is_some_and(|source| source != "same-origin")
}

async fn stream(
    Extension(backend): Extension<Backend>,
    headers: HeaderMap,
    raw: RawQuery,
) -> Response {
    let invalid = || error(StatusCode::BAD_REQUEST, "Anime ou episódio inválido.");
    let Some(params) = query(raw) else {
        return invalid();
    };
    let slug = params.get("anime").map_or("", String::as_str);
    let episode = params.get("episode").map_or("", String::as_str);
    let Some(number) = episode
        .parse::<u64>()
        .ok()
        .filter(|n| (1..=9_007_199_254_740_991).contains(n))
    else {
        return invalid();
    };
    if !valid_slug(slug) || slug.bytes().any(|b| b.is_ascii_uppercase()) || episode.starts_with('+')
    {
        return invalid();
    }
    let mut args = format!("anime={slug}&episode={number}");
    if let Some(source) = params.get("sourceId") {
        if source.is_empty()
            || !source
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'_' | b'-'))
        {
            return invalid();
        }
        args.push_str(&format!("&sourceId={source}"));
    }
    let refresh = params.get("refresh").is_some_and(|value| value == "1");
    let result = if refresh {
        let cookie = headers
            .get(header::COOKIE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        if !cookie.split(';').any(|pair| {
            pair.trim()
                .strip_prefix("access_token=")
                .is_some_and(|v| !v.is_empty())
        }) {
            return error(
                StatusCode::BAD_REQUEST,
                "Autenticação necessária para atualizar a fonte.",
            );
        }
        if cross_origin(&headers, &backend.site) {
            return error(StatusCode::FORBIDDEN, "Origem inválida.");
        }
        // A extração síncrona forçada pelo usuário pode demorar até um minuto.
        match backend
            .client
            .get(format!("{}/stream/source?{args}&refresh=1", backend.api))
            .header(header::COOKIE, cookie)
            .timeout(Duration::from_secs(65))
            .send()
            .await
        {
            Ok(res) => {
                let status = res.status();
                let data = read_json(res).await;
                if status.is_client_error() || status.is_server_error() {
                    return json_response(
                        status,
                        data.unwrap_or_else(
                            || json!({"message":"Não foi possível atualizar a fonte do vídeo."}),
                        ),
                        "no-store",
                    );
                }
                data.filter(|_| status.is_success())
            }
            Err(_) => None,
        }
    } else {
        backend
            .get(&format!("/stream/source/async?{args}"), 0)
            .await
    };
    match result {
        Some(data) if data["src"].is_string() => json_response(
            StatusCode::OK,
            data,
            if refresh {
                "no-store"
            } else {
                "public, s-maxage=300, stale-while-revalidate=300"
            },
        ),
        Some(data) if data["jobId"].is_string() => {
            json_response(StatusCode::ACCEPTED, data, "no-store")
        }
        _ => error(
            StatusCode::BAD_GATEWAY,
            "Não foi possível obter o vídeo deste episódio.",
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_same_origin_browser_writes() {
        let site = "https://animesice.app";
        let mut headers = HeaderMap::new();
        headers.insert(header::ORIGIN, site.parse().unwrap());
        assert!(!cross_origin(&headers, site));
        headers.insert(
            header::ORIGIN,
            "https://animesice.app.evil.test".parse().unwrap(),
        );
        assert!(cross_origin(&headers, site));
        headers.remove(header::ORIGIN);
        headers.insert("sec-fetch-site", "cross-site".parse().unwrap());
        assert!(cross_origin(&headers, site));
    }
}
