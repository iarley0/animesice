use super::{Backend, query, read_json, valid_slug};
use crate::backend::read_body;
use axum::{
    Extension,
    extract::{Path, RawQuery},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use regex::Regex;
use reqwest::{Client, Url};
use serde_json::Value;
use std::{collections::HashMap, sync::LazyLock, time::Duration};
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

fn safe_https(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
}

fn blog_cover(url: &Url) -> bool {
    let host = url.host_str().unwrap_or("");
    safe_https(url)
        && (host == "meusanimes.blog" || host.ends_with(".meusanimes.blog"))
        && url.path().starts_with("/wp-content/uploads/")
        && url.path().rsplit_once('.').is_some_and(|(_, ext)| {
            matches!(
                ext.to_ascii_lowercase().as_str(),
                "jpg" | "jpeg" | "png" | "webp" | "avif" | "gif"
            )
        })
}

fn mal_cover(html: &str) -> Option<Url> {
    static META: LazyLock<Regex> = LazyLock::new(|| Regex::new("(?i)<meta\\b[^>]*>").unwrap());
    static IMAGE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"(?i)\bproperty=["']og:image["']"#).unwrap());
    static CONTENT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"(?i)\bcontent=["']([^"']+)["']"#).unwrap());
    let tag = META
        .find_iter(html)
        .find(|tag| IMAGE.is_match(tag.as_str()))?;
    let url = Url::parse(&CONTENT.captures(tag.as_str())?[1].replace("&amp;", "&")).ok()?;
    (safe_https(&url)
        && url.host_str() == Some("cdn.myanimelist.net")
        && url.path().starts_with("/images/anime/"))
    .then_some(url)
}

fn normalize(title: &str) -> String {
    title
        .nfkd()
        .filter(|c| !is_combining_mark(*c))
        .flat_map(char::to_lowercase)
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn choose_id(title: &str, anime: &Value, search: &Value) -> Option<u64> {
    let query = normalize(title);
    if query.is_empty() {
        return None;
    }
    let prefix = format!("{query} ");
    let mut exact = Vec::new();
    let mut related = Vec::new();
    for group in search["categories"]
        .as_array()?
        .iter()
        .filter(|item| item["type"] == "anime")
    {
        for item in group["items"].as_array().into_iter().flatten() {
            if !item["id"].as_u64().is_some_and(|id| id > 0) {
                continue;
            }
            let name = normalize(item["name"].as_str().unwrap_or(""));
            if name == query {
                exact.push(item)
            } else if name.starts_with(&prefix) {
                related.push(item)
            }
        }
    }
    let partial = exact.is_empty();
    let mut matches = if partial { related } else { exact };
    let format = match anime["format"].as_str() {
        Some("MOVIE") => "Movie",
        Some("SPECIAL") => "Special",
        Some("MUSIC") => "Music",
        Some(name @ ("TV" | "OVA" | "ONA")) => name,
        _ => "",
    };
    let year = anime["year"].as_u64().unwrap_or_default();
    let filters = [
        ("media_type", Value::from(format), !format.is_empty()),
        ("start_year", Value::from(year), year > 0),
    ];
    for (key, wanted, active) in filters {
        if !active {
            continue;
        }
        if matches.iter().any(|item| item["payload"][key] == wanted) {
            matches.retain(|item| item["payload"][key] == wanted);
        } else if partial
            && matches.iter().any(|item| {
                let recorded = &item["payload"][key];
                recorded.as_u64().is_some_and(|n| n > 0)
                    || recorded.as_str().is_some_and(|s| !s.is_empty())
            })
        {
            return None;
        }
    }
    if matches.len() == 1 {
        matches[0]["id"].as_u64()
    } else {
        None
    }
}

async fn fetch(client: &Client, url: Url, accept: &str) -> Option<reqwest::Response> {
    client
        .get(url)
        .timeout(Duration::from_secs(10))
        .header(header::USER_AGENT, USER_AGENT)
        .header(header::ACCEPT, accept)
        .send()
        .await
        .ok()
        .filter(|res| res.status().is_success())
}

async fn mal_id(client: &Client, anime: &Value) -> Option<u64> {
    if let Some(id) = anime["malId"].as_u64().filter(|n| *n > 0) {
        return Some(id);
    }
    static AUDIO: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?i)\s+(dublado|legendado)$").unwrap());
    let title = AUDIO.replace(anime["title"].as_str()?.trim(), "");
    if title.is_empty() {
        return None;
    }
    let url = Url::parse_with_params(
        "https://myanimelist.net/search/prefix.json",
        &[("type", "anime"), ("keyword", title.as_ref()), ("v", "1")],
    )
    .ok()?;
    let data = read_json(fetch(client, url, "application/json").await?).await?;
    choose_id(&title, anime, &data)
}

async fn image(client: &Client, url: Url) -> Option<Response> {
    let response = fetch(client, url, "image/*").await?;
    let mime = response
        .headers()
        .get(header::CONTENT_TYPE)?
        .to_str()
        .ok()?
        .split(';')
        .next()?
        .trim()
        .to_ascii_lowercase();
    if !matches!(
        mime.as_str(),
        "image/jpeg" | "image/png" | "image/webp" | "image/avif" | "image/gif"
    ) {
        return None;
    }
    let body = read_body(response)
        .await
        .filter(|bytes| !bytes.is_empty())?;
    Some(
        (
            [
                (header::CONTENT_TYPE, mime.as_str()),
                (
                    header::CACHE_CONTROL,
                    "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
                ),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            ],
            body,
        )
            .into_response(),
    )
}

async fn record(backend: &Backend, path: &str) -> Result<Value, StatusCode> {
    let res = backend
        .client
        .get(format!("{}{path}", backend.api))
        .send()
        .await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    if res.status() == StatusCode::NOT_FOUND {
        return Err(StatusCode::NOT_FOUND);
    }
    if !res.status().is_success() {
        return Err(StatusCode::BAD_GATEWAY);
    }
    read_json(res).await.ok_or(StatusCode::BAD_GATEWAY)
}

async fn cover(
    backend: &Backend,
    slug: &str,
    params: HashMap<String, String>,
) -> Result<Response, StatusCode> {
    if !valid_slug(slug) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let anime = record(backend, &format!("/anime/{slug}")).await?;
    if let Some(source) = params.get("source") {
        let url = Url::parse(source)
            .ok()
            .filter(blog_cover)
            .ok_or(StatusCode::BAD_REQUEST)?;
        let known = |value: &Value| value.as_str() == Some(source);
        if !known(&anime["coverImage"]) && !known(&anime["bannerImage"]) {
            let episode = params
                .get("episode")
                .filter(|v| {
                    !v.is_empty() && !v.starts_with('0') && v.bytes().all(|b| b.is_ascii_digit())
                })
                .ok_or(StatusCode::BAD_REQUEST)?;
            let data = record(backend, &format!("/episode/{slug}/{episode}")).await?;
            if !known(&data["thumbnailUrl"]) {
                return Err(StatusCode::BAD_REQUEST);
            }
        }
        if let Some(image) = image(&backend.client, url).await {
            return Ok(image);
        }
    }
    let id = mal_id(&backend.client, &anime)
        .await
        .ok_or(StatusCode::NOT_FOUND)?;
    let url = Url::parse(&format!("https://myanimelist.net/anime/{id}"))
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    let response = fetch(&backend.client, url, "text/html")
        .await
        .ok_or(StatusCode::BAD_GATEWAY)?;
    let html = read_body(response).await.ok_or(StatusCode::BAD_GATEWAY)?;
    let url = mal_cover(&String::from_utf8_lossy(&html)).ok_or(StatusCode::BAD_GATEWAY)?;
    image(&backend.client, url)
        .await
        .ok_or(StatusCode::BAD_GATEWAY)
}

pub async fn get(
    Extension(backend): Extension<Backend>,
    Path(slug): Path<String>,
    raw: RawQuery,
) -> Response {
    let params = if raw.0.is_none() {
        Some(HashMap::new())
    } else {
        query(raw)
    };
    let result = match params {
        Some(params) => cover(&backend, &slug, params).await,
        None => Err(StatusCode::BAD_REQUEST),
    };
    result.unwrap_or_else(|status| (status, [(header::CACHE_CONTROL, "no-store")]).into_response())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn accepts_only_expected_image_origins() {
        assert!(blog_cover(
            &Url::parse("https://i.meusanimes.blog/wp-content/uploads/a.jpg").unwrap()
        ));
        for host in [
            "meusanimes.blog.evil.test",
            "user@meusanimes.blog",
            "meusanimes.blog:9000",
            "127.0.0.1",
        ] {
            assert!(!blog_cover(
                &Url::parse(&format!("https://{host}/wp-content/uploads/a.jpg")).unwrap()
            ));
        }
        let html =
            "<meta content='https://cdn.myanimelist.net/images/anime/a.jpg' property='og:image'>";
        assert!(mal_cover(html).is_some());
        assert!(mal_cover(&html.replace("cdn.myanimelist.net", "evil.test")).is_none());
    }

    #[test]
    fn mal_rejects_ambiguous_and_unrelated_titles() {
        let search = json!({"categories":[{"type":"anime","items":[
            {"name":"Doré: 2nd season","id":2,"payload":{"start_year":2020,"media_type":"TV"}},
            {"name":"Dore: 2nd Season","id":3,"payload":{"start_year":2022,"media_type":"TV"}}
        ]}]});
        assert_eq!(choose_id("Dore", &json!({"year":2022}), &search), Some(3));
        assert_eq!(choose_id("Dore 2nd season", &json!({}), &search), None);
        assert_eq!(choose_id("Dore", &json!({"year":2023}), &search), None);
        assert_eq!(choose_id("Dore", &json!({"format":"MOVIE"}), &search), None);
    }
}
