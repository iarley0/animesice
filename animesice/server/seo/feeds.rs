use std::{fmt::Write, sync::LazyLock, time::Duration};

use axum::{
    Extension,
    http::{StatusCode, header},
    response::IntoResponse,
};
use chrono::{DateTime, Utc};
use serde_json::Value;

use super::text;
use crate::backend::Backend;

pub fn legacy_posts() -> &'static [Value] {
    static POSTS: LazyLock<Vec<Value>> = LazyLock::new(|| {
        serde_json::from_str(include_str!("../../dist/legacy-blog.json"))
            .expect("legacy-blog.json inválido")
    });
    &POSTS
}

pub async fn posts(backend: &Backend) -> Option<Vec<Value>> {
    let mut response = backend
        .get("/blog-posts?published=true&page=1&limit=100", 900)
        .await?;
    if response.is_object() {
        response = response["data"].take();
    }
    if let Value::Array(mut list) = response {
        list.retain(|post| post["published"] != false && !text(&post["slug"]).is_empty());
        if !list.is_empty() {
            return Some(list);
        }
    }
    None
}

pub async fn robots(Extension(backend): Extension<Backend>) -> String {
    let mut rules = String::from("User-Agent: *\nAllow: /\n");
    for path in [
        "/me",
        "/perfil",
        "/admin",
        "/settings",
        "/room",
        "/minha-conta",
        "/configuracoes",
        "/sala",
        "/notificacoes",
        "/comunidade/pedidos",
        "/api",
    ] {
        writeln!(rules, "Disallow: {path}").unwrap();
    }
    writeln!(rules, "\nHost: {0}\nSitemap: {0}/sitemap.xml", backend.site).unwrap();
    rules
}

fn xml(input: &str) -> String {
    input
        .replace(
            |c: char| {
                c < ' ' && !matches!(c, '\r' | '\n' | '\t') || matches!(c, '\u{fffe}' | '\u{ffff}')
            },
            "",
        )
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn slug(item: &Value) -> Option<String> {
    let raw = item["slug"].as_str()?;
    if matches!(raw, "" | "." | "..") || raw.len() > 512 {
        return None;
    }
    Some(
        url::form_urlencoded::byte_serialize(raw.as_bytes())
            .collect::<String>()
            .replace('+', "%20"),
    )
}

fn published(post: &Value) -> &str {
    post["publishedAt"]
        .as_str()
        .unwrap_or(text(&post["createdAt"]))
}

fn url_item(body: &mut String, url: &str, frequency: &str, priority: f32, date: &str) {
    write!(body, "<url><loc>{}</loc>", xml(url)).unwrap();
    if DateTime::parse_from_rfc3339(date).is_ok() {
        write!(body, "<lastmod>{date}</lastmod>").unwrap();
    }
    writeln!(
        body,
        "<changefreq>{frequency}</changefreq><priority>{priority}</priority></url>"
    )
    .unwrap();
}

async fn sitemap_xml(backend: &Backend) -> Result<String, StatusCode> {
    let site = &backend.site;
    let mut body = String::from(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
"#,
    );
    for (path, priority) in [
        ("", 1.),
        ("/animes", 0.9),
        ("/inicio", 0.8),
        ("/calendario", 0.8),
        ("/lancamentos", 0.8),
        ("/top", 0.7),
        ("/generos", 0.7),
        ("/mangas", 0.7),
        ("/blog", 0.6),
        ("/doacoes", 0.6),
        ("/sobre", 0.5),
    ] {
        url_item(&mut body, &format!("{site}{path}"), "daily", priority, "");
    }
    let (posts, genres) = tokio::join!(posts(backend), backend.get("/genre", 3600));
    for post in posts.as_deref().unwrap_or_else(|| legacy_posts()) {
        if let Some(slug) = slug(post) {
            let date = post["updatedAt"].as_str().unwrap_or(published(post));
            url_item(
                &mut body,
                &format!("{site}/blog/{slug}"),
                "monthly",
                0.5,
                date,
            );
        }
    }
    if let Some(Value::Array(genres)) = genres {
        for slug in genres.iter().filter_map(slug) {
            url_item(
                &mut body,
                &format!("{site}/generos/{slug}"),
                "weekly",
                0.6,
                "",
            );
        }
    }
    for page in 1..=50 {
        let path = format!("/anime?page={page}&limit=200&includeHentai=1");
        let result = backend
            .get(&path, 3600)
            .await
            .ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
        let Some(items) = result["data"].as_array().filter(|items| !items.is_empty()) else {
            break;
        };
        for item in items.iter().take(200) {
            if let Some(slug) = slug(item) {
                url_item(
                    &mut body,
                    &format!("{site}/animes/{slug}"),
                    "weekly",
                    0.8,
                    text(&item["updatedAt"]),
                );
            }
        }
        if page >= result["meta"]["totalPages"].as_u64().unwrap_or(page) {
            break;
        }
    }
    body.push_str("</urlset>");
    Ok(body)
}

pub async fn sitemap(
    Extension(backend): Extension<Backend>,
) -> Result<impl IntoResponse, StatusCode> {
    let xml = tokio::time::timeout(Duration::from_secs(30), sitemap_xml(&backend))
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)??;
    Ok((
        [
            (header::CONTENT_TYPE, "application/xml; charset=utf-8"),
            (
                header::CACHE_CONTROL,
                "public, s-maxage=3600, stale-if-error=86400",
            ),
        ],
        xml,
    ))
}

fn render_rss(site: &str, posts: &[Value]) -> String {
    let site = xml(site);
    let now = Utc::now().to_rfc2822();
    let mut body = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>AnimesIce Blog</title><description>Notícias, listas e guias de animes</description>
<link>{site}/blog</link><atom:link href="{site}/blog/rss" rel="self" type="application/rss+xml"/>
<language>pt-br</language><lastBuildDate>{now}</lastBuildDate>
"#
    );
    for post in posts {
        let Some(slug) = slug(post) else { continue };
        let url = format!("{site}/blog/{slug}");
        write!(body, "<item><title>{}</title><description>{}</description><link>{url}</link><guid isPermaLink=\"true\">{url}</guid>",
            xml(text(&post["title"])), xml(text(&post["description"]))).unwrap();
        if let Ok(date) = DateTime::parse_from_rfc3339(published(post)) {
            write!(body, "<pubDate>{}</pubDate>", date.to_rfc2822()).unwrap();
        }
        writeln!(
            body,
            "<category>{}</category></item>",
            xml(text(&post["category"]))
        )
        .unwrap();
    }
    body.push_str("</channel></rss>");
    body
}

pub async fn rss(Extension(backend): Extension<Backend>) -> impl IntoResponse {
    let posts = posts(&backend).await;
    let cache = if posts.is_some() {
        "public, s-maxage=900, stale-while-revalidate=86400"
    } else {
        "no-store"
    };
    (
        [
            (header::CONTENT_TYPE, "application/rss+xml; charset=utf-8"),
            (header::CACHE_CONTROL, cache),
        ],
        render_rss(
            &backend.site,
            posts.as_deref().unwrap_or_else(|| legacy_posts()),
        ),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rss_escapes_text_and_encodes_slugs() {
        let post =
            json!({"slug":"a/b ?q=1", "title":"A&B<item>\0", "publishedAt":"2026-11-30T10:20:00Z"});
        let rss = render_rss("https://animesice.app", &[post]);
        assert!(rss.contains("<title>A&amp;B&lt;item&gt;</title>"));
        assert!(rss.contains("/blog/a%2Fb%20%3Fq%3D1"));
        assert!(rss.contains("<pubDate>Mon, 30 Nov 2026 10:20:00 +0000</pubDate>"));
    }

    #[test]
    fn legacy_blog_matches_application_fallback() {
        assert!(
            legacy_posts()
                .iter()
                .any(|p| p["slug"] == "melhores-animes-2026")
        );
    }
}
