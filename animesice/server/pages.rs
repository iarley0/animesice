use crate::{backend::Backend, seo};
use axum::{
    Extension,
    extract::{MatchedPath, Path, RawQuery},
    http::{HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Redirect, Response},
};
use rustjx::{Metadata, Page};
use serde_json::{Map, Value, json};
use std::{collections::HashMap, time::Duration};

#[derive(Clone, Copy)]
pub struct PageConfig {
    pub fast_shell: bool,
}

impl Default for PageConfig {
    fn default() -> Self {
        Self { fast_shell: true }
    }
}

fn encode_segment(raw: &str) -> String {
    url::form_urlencoded::byte_serialize(raw.as_bytes())
        .collect::<String>()
        .replace('+', "%20")
}

fn safe_segment(raw: &str) -> Option<&str> {
    (!raw.is_empty() && !matches!(raw, "." | "..") && !raw.contains(['/', '\\', '\0']))
        .then_some(raw)
}

fn parse_query(raw: Option<&str>) -> (HashMap<String, Vec<String>>, Value) {
    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    for (k, v) in url::form_urlencoded::parse(raw.unwrap_or("").as_bytes()).into_owned() {
        map.entry(k).or_default().push(v);
    }
    let mut obj = Map::with_capacity(map.len());
    for (k, vals) in &map {
        if vals.len() == 1 {
            obj.insert(k.clone(), Value::String(vals[0].clone()));
        } else {
            obj.insert(
                k.clone(),
                Value::Array(vals.iter().cloned().map(Value::String).collect()),
            );
        }
    }
    (map, Value::Object(obj))
}

fn first<'a>(map: &'a HashMap<String, Vec<String>>, key: &str) -> Option<&'a str> {
    map.get(key).and_then(|v| v.first()).map(String::as_str)
}

fn parse_page(raw: Option<&str>) -> u64 {
    let Some(raw) = raw else { return 1 };
    let trimmed = raw.trim_start();
    let rest = trimmed.strip_prefix('+').unwrap_or(trimmed);
    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return 1;
    }
    digits.parse::<u64>().ok().filter(|&n| n > 0).unwrap_or(1)
}

fn parse_episode_number(raw: &str) -> Option<&str> {
    let s = raw.trim();
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
        return None;
    }
    let val = s.parse::<f64>().ok()?;
    (val.is_finite() && val >= 0.0).then_some(s)
}

fn is_catalog_manga(value: &Value) -> bool {
    let Some(obj) = value.as_object() else {
        return false;
    };
    let non_empty = |k: &str| {
        obj.get(k)
            .and_then(Value::as_str)
            .is_some_and(|s| !s.is_empty())
    };
    let str_list = |k: &str| {
        obj.get(k)
            .and_then(Value::as_array)
            .is_some_and(|a| a.iter().all(Value::is_string))
    };
    let opt_str = |k: &str| {
        matches!(
            obj.get(k),
            None | Some(Value::Null) | Some(Value::String(_))
        )
    };
    non_empty("slug")
        && non_empty("title")
        && obj.get("synopsis").is_some_and(Value::is_string)
        && str_list("genres")
        && str_list("languages")
        && obj
            .get("status")
            .and_then(Value::as_str)
            .is_some_and(|s| matches!(s, "ONGOING" | "COMPLETED" | "HIATUS" | "CANCELLED"))
        && opt_str("coverUrl")
        && opt_str("author")
}

fn array_or_empty(value: Option<Value>) -> Value {
    match value {
        Some(Value::Array(items)) => Value::Array(items),
        _ => Value::Array(Vec::new()),
    }
}

fn paginated_items(value: &Option<Value>) -> (Value, u64, u64) {
    match value {
        Some(v) => {
            let items = v["data"].as_array().cloned().unwrap_or_default();
            let total = v["meta"]["total"].as_u64().unwrap_or(0);
            let total_pages = v["meta"]["totalPages"].as_u64().unwrap_or(1);
            (Value::Array(items), total, total_pages)
        }
        None => (Value::Array(Vec::new()), 0, 1),
    }
}

fn temp_redirect(target: &str) -> Response {
    (
        StatusCode::TEMPORARY_REDIRECT,
        [
            (header::LOCATION, target),
            (header::CACHE_CONTROL, "no-store"),
        ],
    )
        .into_response()
}

async fn load_error(page: Page, path: &str, status: StatusCode) -> Response {
    let props = json!({ "path": path, "loadError": "Não foi possível carregar esta página. Tente novamente." });
    let meta = Metadata {
        robots: Some("noindex".into()),
        ..Metadata::title("Sinal interrompido | AnimesIce")
    };
    let mut response = page.render(props, meta).await;
    *response.status_mut() = status;
    response
}

pub async fn render(
    mut page: Page,
    Extension(backend): Extension<Backend>,
    Extension(config): Extension<PageConfig>,
    matched: MatchedPath,
    Path(params): Path<HashMap<String, String>>,
    uri: Uri,
    raw_query: RawQuery,
) -> Response {
    let route = matched.as_str();
    let fast_shell = config.fast_shell;
    let (query_map, search_params) = parse_query(raw_query.0.as_deref());
    let path = uri.path_and_query().map_or("/", |pq| pq.as_str());

    let mut public_cache: Option<&'static str> = None;
    let data: Value = match route {
        "/" => {
            let trending = backend.get("/anime/trending?limit=12", 300).await;
            if trending.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({ "trending": trending })
        }
        "/inicio" => {
            let (trending, animes_res, latest, recent, mangas_res, latest_chapters, calendar) =
                tokio::join!(
                    backend.get("/anime/trending?limit=12", 60),
                    backend.get("/anime?page=1&limit=12", 60),
                    backend.get("/episode/latest?limit=12", 60),
                    backend.get("/anime/recently-added?limit=12", 60),
                    backend.get("/mangas?sort=popular&page=1", 60),
                    backend.get("/mangas/latest-chapters?limit=12", 60),
                    backend.get("/anime/calendar/myanimelist", 300),
                );
            if trending.is_some()
                && animes_res.is_some()
                && latest.is_some()
                && recent.is_some()
                && mangas_res.is_some()
                && latest_chapters.is_some()
            {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=60, stale-while-revalidate=300");
            }
            let animes = animes_res
                .and_then(|v| v["data"].as_array().cloned())
                .unwrap_or_default();
            let popular_mangas: Vec<Value> = mangas_res
                .and_then(|v| v["items"].as_array().cloned())
                .unwrap_or_default()
                .into_iter()
                .filter(is_catalog_manga)
                .collect();
            json!({
                "trending": trending,
                "animes": animes,
                "latest": array_or_empty(latest),
                "recent": array_or_empty(recent),
                "popularMangas": popular_mangas,
                "latestChapters": latest_chapters,
                "calendar": calendar,
            })
        }
        "/animes" => {
            let page_num = parse_page(first(&query_map, "page"));
            let res = backend
                .get(&format!("/anime?page={page_num}&limit=24&sort=rating"), 300)
                .await;
            let (animes, total, total_pages) = paginated_items(&res);
            if res.is_some() && page_num > total_pages && total_pages > 0 {
                return temp_redirect(&format!("/animes?page={total_pages}"));
            }
            if res.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({
                "page": page_num,
                "animes": animes,
                "total": total,
                "totalPages": total_pages,
                "failed": res.is_none(),
            })
        }
        "/lancamentos" => {
            let page_num = parse_page(first(&query_map, "page"));
            let res = backend
                .get(
                    &format!("/anime?page={page_num}&limit=24&status=LANCAMENTO&sort=rating"),
                    300,
                )
                .await;
            let (animes, total, total_pages) = paginated_items(&res);
            if res.is_some() && page_num > total_pages && total_pages > 0 {
                return temp_redirect(&format!("/lancamentos?page={total_pages}"));
            }
            if res.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({
                "page": page_num,
                "animes": animes,
                "total": total,
                "totalPages": total_pages,
                "failed": res.is_none(),
            })
        }
        "/buscar" => {
            let q = first(&query_map, "q")
                .or_else(|| first(&query_map, "search"))
                .unwrap_or("")
                .trim()
                .to_owned();
            let page_num = parse_page(first(&query_map, "page"));
            let genres_param = query_map
                .get("genres")
                .map(|vals| vals.join(","))
                .unwrap_or_default();
            let status = first(&query_map, "status").unwrap_or("").to_owned();
            let audio = first(&query_map, "audio").unwrap_or("").to_owned();
            let format = first(&query_map, "format").unwrap_or("").to_owned();
            let year = first(&query_map, "year").unwrap_or("").to_owned();
            let season = first(&query_map, "season").unwrap_or("").to_owned();
            let sort = first(&query_map, "sort").unwrap_or("").to_owned();
            let adult_opt_in = first(&query_map, "adult") == Some("1");
            let include_adult = adult_opt_in || genres_param.split(',').any(|g| g == "hentai");

            let has_query = !q.is_empty()
                || !genres_param.is_empty()
                || !status.is_empty()
                || !audio.is_empty()
                || !format.is_empty()
                || !year.is_empty()
                || !season.is_empty()
                || !sort.is_empty()
                || adult_opt_in;

            let search_path = if has_query {
                let qs = {
                    let mut ser = url::form_urlencoded::Serializer::new(String::new());
                    ser.append_pair("page", &page_num.to_string());
                    ser.append_pair("limit", "24");
                    if !q.is_empty() {
                        ser.append_pair("search", &q);
                    }
                    if !genres_param.is_empty() {
                        ser.append_pair("genres", &genres_param);
                    }
                    if !status.is_empty() {
                        ser.append_pair("status", &status);
                    }
                    if !audio.is_empty() {
                        ser.append_pair("audio", &audio);
                    }
                    if !format.is_empty() {
                        ser.append_pair("format", &format);
                    }
                    if !year.is_empty() {
                        ser.append_pair("year", &year);
                    }
                    if !season.is_empty() {
                        ser.append_pair("season", &season);
                    }
                    if !sort.is_empty() {
                        ser.append_pair("sort", &sort);
                    }
                    if include_adult {
                        ser.append_pair("includeHentai", "1");
                    }
                    ser.finish()
                };
                Some(format!("/anime?{qs}"))
            } else {
                None
            };

            let (search_res, genres) = match search_path {
                Some(ref api_path) => {
                    tokio::join!(backend.get(api_path, 0), backend.get("/genre", 300))
                }
                None => (None, backend.get("/genre", 300).await),
            };
            let (results, total, total_pages) = paginated_items(&search_res);
            if search_res.is_some() && page_num > total_pages && total_pages > 0 {
                let mut ser = url::form_urlencoded::Serializer::new(String::new());
                ser.append_pair("page", &total_pages.to_string());
                if !q.is_empty() {
                    ser.append_pair("q", &q);
                }
                if !genres_param.is_empty() {
                    ser.append_pair("genres", &genres_param);
                }
                if !status.is_empty() {
                    ser.append_pair("status", &status);
                }
                if !audio.is_empty() {
                    ser.append_pair("audio", &audio);
                }
                if !format.is_empty() {
                    ser.append_pair("format", &format);
                }
                if !year.is_empty() {
                    ser.append_pair("year", &year);
                }
                if !season.is_empty() {
                    ser.append_pair("season", &season);
                }
                if !sort.is_empty() {
                    ser.append_pair("sort", &sort);
                }
                if adult_opt_in {
                    ser.append_pair("adult", "1");
                }
                return temp_redirect(&format!("/buscar?{}", ser.finish()));
            }
            json!({
                "page": page_num,
                "genres": genres,
                "results": results,
                "total": total,
                "totalPages": total_pages,
                "failed": has_query && search_res.is_none(),
            })
        }
        "/calendario" => {
            let qs = {
                let mut ser = url::form_urlencoded::Serializer::new(String::new());
                if let Some(season) = first(&query_map, "season").filter(|s| !s.is_empty()) {
                    ser.append_pair("season", season);
                }
                if let Some(year) = first(&query_map, "year").filter(|s| !s.is_empty()) {
                    ser.append_pair("year", year);
                }
                ser.finish()
            };
            let calendar = backend
                .get(&format!("/anime/calendar/myanimelist?{qs}"), 300)
                .await;
            if calendar.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({ "calendar": calendar })
        }
        "/generos" => {
            let genres = backend.get("/genre", 300).await;
            if genres.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({ "genres": genres })
        }
        "/generos/{slug}" => {
            let Some(slug) = params.get("slug").and_then(|s| safe_segment(s)) else {
                return page.not_found().await;
            };
            let page_num = parse_page(first(&query_map, "page"));
            let enc = encode_segment(slug);
            let hentai = if slug == "hentai" {
                "&includeHentai=1"
            } else {
                ""
            };
            let res = match backend
                .get_required(
                    &format!("/genre/{enc}/animes?page={page_num}&limit=24{hentai}"),
                    0,
                )
                .await
            {
                Ok(val) => val,
                Err(StatusCode::NOT_FOUND) => return page.not_found().await,
                Err(status) => return load_error(page, path, status).await,
            };
            if !res["genre"].is_object() {
                return page.not_found().await;
            }
            let total_pages = res["meta"]["totalPages"].as_u64().unwrap_or(1);
            if page_num > total_pages && total_pages > 0 {
                return temp_redirect(&format!("/generos/{enc}?page={total_pages}"));
            }
            json!({
                "slug": slug,
                "page": page_num,
                "genre": res["genre"],
                "animes": res["data"].as_array().cloned().unwrap_or_default(),
                "meta": res["meta"],
            })
        }
        "/animes/{slug}" => {
            let Some(slug) = params.get("slug").and_then(|s| safe_segment(s)) else {
                return page.not_found().await;
            };
            let enc = encode_segment(slug);
            let anime_path = format!("/anime/{enc}");
            let related_path = format!("/anime/{enc}/related");
            let similar_path = format!("/recommendation/similar/{enc}?limit=12");
            let (anime_res, related, similar) = tokio::join!(
                backend.get_required(&anime_path, 300),
                backend.get(&related_path, 300),
                backend.get(&similar_path, 300),
            );
            let anime = match anime_res {
                Ok(val) if val.is_object() => val,
                Ok(_) | Err(StatusCode::NOT_FOUND) => return page.not_found().await,
                Err(status) => return load_error(page, path, status).await,
            };
            if related.is_some() && similar.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({ "anime": anime, "related": related, "similar": similar })
        }
        "/animes/{slug}/{number}" => {
            let Some(slug) = params.get("slug").and_then(|s| safe_segment(s)) else {
                return page.not_found().await;
            };
            let Some(number) = params.get("number").and_then(|n| parse_episode_number(n)) else {
                return page.not_found().await;
            };
            let enc = encode_segment(slug);
            let ep_path = format!("/episode/{enc}/{number}");
            let (episode_res, initial_source) = if fast_shell {
                (backend.get_required(&ep_path, 300).await, None)
            } else {
                let src_path = format!("/stream/source/async?anime={enc}&episode={number}");
                let (ep, src) = tokio::join!(
                    backend.get_required(&ep_path, 300),
                    backend.get(&src_path, 0),
                );
                (ep, src)
            };
            let episode = match episode_res {
                Ok(val) if val.is_object() => val,
                Ok(_) | Err(StatusCode::NOT_FOUND) => return page.not_found().await,
                Err(status) => return load_error(page, path, status).await,
            };
            // Default (fast_shell=false): busca source no SSR para TTFB/primeiro paint
            // melhor, resposta private/no-store (dados de sessão/stream). fast_shell=true:
            // shell público cacheável; o player resolve source no client.
            // Controlado por EPISODE_FAST_SHELL_ENABLED (default: false).
            if fast_shell {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({ "episode": episode, "initialSource": initial_source })
        }
        "/top" => {
            let limit = first(&query_map, "limit")
                .and_then(|v| v.parse::<i64>().ok())
                .unwrap_or(30)
                .clamp(1, 100);
            let res = backend.get(&format!("/anime/top?limit={limit}"), 300).await;
            if res.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=300, stale-while-revalidate=600");
            }
            json!({ "animes": array_or_empty(res) })
        }
        "/aleatorio" => {
            json!({ "anime": Value::Null })
        }
        "/perfil/{id}" => {
            let id = params.get("id").map(String::as_str).unwrap_or("");
            let target = format!("/usuarios/{}", encode_segment(id));
            return Redirect::permanent(&target).into_response();
        }
        "/comunidade/feed" => {
            let feed = backend
                .get("/social/feed?page=1&limit=20&scope=global", 30)
                .await;
            if feed.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=30, stale-while-revalidate=120");
            }
            json!({ "feed": feed })
        }
        "/blog" => {
            let posts = seo::posts(&backend).await;
            if posts.is_some() {
                page = page.session_independent();
                public_cache = Some("public, s-maxage=900, stale-while-revalidate=3600");
            }
            json!({ "posts": posts.as_deref().unwrap_or_else(|| seo::legacy_posts()) })
        }
        "/blog/{slug}" => {
            let Some(slug) = params.get("slug").and_then(|s| safe_segment(s)) else {
                return page.not_found().await;
            };
            let enc = encode_segment(slug);
            let post = match backend.get(&format!("/blog-posts/slug/{enc}"), 900).await {
                Some(val) if val.is_object() && val["slug"].is_string() => {
                    page = page.session_independent();
                    public_cache = Some("public, s-maxage=900, stale-while-revalidate=3600");
                    Some(val)
                }
                _ => seo::legacy_posts()
                    .iter()
                    .find(|p| p["slug"].as_str() == Some(slug))
                    .cloned(),
            };
            let Some(post) = post else {
                return page.not_found().await;
            };
            json!({ "post": post })
        }
        "/mangas" => {
            let q = first(&query_map, "q")
                .map(str::trim)
                .filter(|s| !s.is_empty());
            let genre = first(&query_map, "genre")
                .map(str::trim)
                .filter(|s| !s.is_empty());
            let language = first(&query_map, "language")
                .map(str::trim)
                .filter(|s| !s.is_empty());
            let status = first(&query_map, "status")
                .filter(|s| matches!(*s, "ONGOING" | "COMPLETED" | "HIATUS" | "CANCELLED"));
            let sort = first(&query_map, "sort")
                .filter(|s| matches!(*s, "updated" | "popular" | "title"))
                .unwrap_or("updated");
            let page_num = parse_page(first(&query_map, "page"));
            let show_latest = q.is_none()
                && genre.is_none()
                && language.is_none()
                && status.is_none()
                && page_num == 1;

            let qs = {
                let mut ser = url::form_urlencoded::Serializer::new(String::new());
                if let Some(q) = q {
                    ser.append_pair("q", q);
                }
                if let Some(genre) = genre {
                    ser.append_pair("genre", genre);
                }
                if let Some(language) = language {
                    ser.append_pair("language", language);
                }
                if let Some(status) = status {
                    ser.append_pair("status", status);
                }
                ser.append_pair("sort", sort);
                ser.append_pair("page", &page_num.to_string());
                ser.finish()
            };

            let list_path = format!("/mangas?{qs}");
            let (catalog, latest_chapters) = if show_latest {
                tokio::join!(
                    backend.get(&list_path, 0),
                    backend.get("/mangas/latest-chapters?limit=12", 0),
                )
            } else {
                (backend.get(&list_path, 0).await, None)
            };
            json!({ "catalog": catalog, "latestChapters": latest_chapters })
        }
        "/mangas/{slug}" => {
            let Some(slug) = params.get("slug").and_then(|s| safe_segment(s)) else {
                return page.not_found().await;
            };
            let manga = match backend
                .get_required(&format!("/mangas/{}", encode_segment(slug)), 0)
                .await
            {
                Ok(val) if val.is_object() => val,
                Ok(_) | Err(StatusCode::NOT_FOUND) => return page.not_found().await,
                Err(status) => return load_error(page, path, status).await,
            };
            json!({ "manga": manga })
        }
        "/sala/{slug}" => {
            let Some(slug) = params.get("slug").and_then(|s| safe_segment(s)) else {
                return page.not_found().await;
            };
            let room = backend
                .get(&format!("/room/{}", encode_segment(slug)), 0)
                .await;
            let anime = if let Some(anime_slug) = room
                .as_ref()
                .and_then(|r| r["animeSlug"].as_str())
                .and_then(safe_segment)
            {
                backend
                    .get(&format!("/anime/{}", encode_segment(anime_slug)), 300)
                    .await
            } else {
                None
            };
            json!({ "room": room, "anime": anime })
        }
        "/sobre" | "/dmca" | "/privacidade" | "/comunidade/regras" => {
            page = page.session_independent();
            public_cache = Some("public, s-maxage=3600, stale-while-revalidate=86400");
            json!({})
        }
        _ => json!({}),
    };

    if let Some(cache) = public_cache {
        page = page.cache_control(HeaderValue::from_static(cache));
        if route != "/" && route != "/inicio" {
            page = page.client_cache(Duration::from_secs(30));
        }
    } else if matches!(
        route,
        "/buscar" | "/aleatorio" | "/mangas" | "/mangas/{slug}"
    ) {
        page = page.cache_control(HeaderValue::from_static("no-store"));
    } else {
        page = page.cache_control(HeaderValue::from_static("private, no-store"));
    }

    let props = json!({
        "path": path,
        "params": params,
        "searchParams": search_params,
        "data": data,
    });
    let (page, meta) = seo::metadata(page, route, &props, &backend.site);
    page.render(props, meta).await
}
