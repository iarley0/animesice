mod feeds;
mod og;

use axum::{Router, routing::get};
use rustjx::{Metadata, Page};
use serde_json::Value;
use url::Url;

pub use feeds::{legacy_posts, posts};

pub fn router() -> Router {
    Router::new()
        .route("/robots.txt", get(feeds::robots))
        .route("/sitemap.xml", get(feeds::sitemap))
        .route("/blog/rss", get(feeds::rss))
        .route("/animes/{slug}/opengraph-image", get(og::image))
        // Compartilhamentos antigos usam o sufixo gravado no manifesto de rotas.
        .route("/animes/{slug}/opengraph-image-ec41ys", get(og::image))
}

const TITLE: &str = "AnimesIce — Assistir animes online em HD, legendados e dublados";
const DESCRIPTION: &str = "Assistir animes online em HD, legendados e dublados. Catálogo completo com milhares de títulos, sinopses, avaliação da comunidade e episódios atualizados.";

fn text(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}

fn page_copy(route: &str) -> (&'static str, &'static str) {
    match route {
        "/" => (
            "AnimesIce — Descubra e assista a animes online",
            "Encontre animes dublados e legendados, explore os mais bem avaliados pela comunidade e acompanhe a programação semanal.",
        ),
        "/inicio" => (
            TITLE,
            "Assistir animes online em HD, legendados e dublados. Catálogo completo com milhares de títulos, sinopses, avaliação da comunidade e episódios atualizados diariamente.",
        ),
        "/animes" => (
            "Animes — Catálogo completo de animes",
            "Navegue pelo catálogo completo de animes do AnimesIce. Encontre seus animes favoritos, descubra novos títulos e acompanhe as séries em lançamento.",
        ),
        "/lancamentos" => (
            "Animes em lançamento — Novos episódios toda semana",
            "Animes em lançamento com novos episódios toda semana. Acompanhe seus animes favoritos no AnimesIce.",
        ),
        "/calendario" => (
            "Calendário de animes — Programação semanal de episódios",
            "Calendário semanal de animes — saiba quando cada episódio sai. Acompanhe a programação completa no AnimesIce.",
        ),
        "/buscar" => (
            "Buscar animes — Encontre por título, gênero, ano e mais",
            "Busque animes por título, gênero, ano, formato, status e mais. Encontre exatamente o que procura no AnimesIce.",
        ),
        "/blog" => (
            "Blog — Notícias, listas e guias de animes",
            "Blog do AnimesIce com notícias, listas recomendadas, guias de temporadas e conteúdos exclusivos sobre o mundo dos animes.",
        ),
        "/generos" => (
            "Gêneros — Todos os gêneros de anime",
            "Explore todos os gêneros de anime disponíveis no AnimesIce. Encontre ações, aventuras, comédia, drama, fantasia e muito mais.",
        ),
        "/top" => (
            "Top Animes — Melhores avaliados pela comunidade",
            "Os animes mais bem avaliados da plataforma, ranqueados por nota da comunidade. Descubra os melhores animes para assistir.",
        ),
        "/sobre" => (
            "Sobre o AnimesIce",
            "Conheça o AnimesIce, sua proposta editorial, as fontes das informações do catálogo e os canais de contato.",
        ),
        "/mangas" => (
            "Mangás — AnimeSice",
            "Descubra mangás, acompanhe capítulos e continue sua leitura.",
        ),
        "/biblioteca" => (
            "Minha biblioteca",
            "Sua biblioteca de animes — listas, favoritos e histórico.",
        ),
        "/biblioteca-mangas" => ("Minha biblioteca de mangás — AnimeSice", DESCRIPTION),
        "/gacha/colecao" => (
            "Minha coleção | AnimeSice",
            "Gerencie suas skins de perfil e personalize suas cartas.",
        ),
        "/gacha/inventario" => (
            "Inventário | AnimeSice",
            "Acompanhe seus saldos, abra essências e gerencie proteções de reroll no Gacha AnimeSice.",
        ),
        "/gacha/inventario/fragmentos" => (
            "Fragmentos · Inventário | AnimeSice",
            "Gerencie fragmentos de foil e minerais, forje gemas permanentes, fabrique pedras e melhore suas cartas no Gacha AnimeSice.",
        ),
        "/gacha/mercado-noturno" => (
            "Mercado Noturno | AnimesIce",
            "Revele as cartas e skins da seleção semanal do Mercado Noturno do AnimesIce.",
        ),
        "/gacha/recompensas" => (
            "Central de Recompensas · Gacha",
            "Resgate seus Cristais diários, acompanhe seu ritual semanal e gire a Roleta de Prêmios do Gacha do AnimesIce.",
        ),
        "/gacha/trade-up" => (
            "Trade-up | AnimeSice",
            "Combine cartas ou recicle skins da mesma raridade para forjar novos colecionáveis no Gacha AnimeSice.",
        ),
        "/dmca" => (
            "DMCA / Contato",
            "Canal para notificações de direitos autorais e contato.",
        ),
        "/privacidade" => (
            "Política de Privacidade",
            "Como a AnimesIce coleta e trata dados pessoais.",
        ),
        "/test-crystal" => ("Teste do cristal animado", DESCRIPTION),
        _ => (TITLE, DESCRIPTION),
    }
}

fn anime_description(anime: &Value) -> String {
    let audio = if anime["audio"] == "DUBLADO" {
        "dublado em português"
    } else {
        "legendado"
    };
    let mut parts = vec![format!("Assistir {} {audio} em HD", text(&anime["title"]))];
    let genres = anime["genres"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|g| g["name"].as_str())
        .take(3)
        .collect::<Vec<_>>();
    if !genres.is_empty() {
        parts.push(format!("Gêneros: {}", genres.join(", ")));
    }
    if let Some(episodes) = anime["episodes"]
        .as_array()
        .filter(|items| !items.is_empty())
    {
        parts.push(format!("{} episódios", episodes.len()));
    }
    if let Some(year) = anime["year"].as_u64() {
        parts.push(format!("Ano: {year}"));
    }
    let on_air = text(&anime["status"]).to_ascii_uppercase().contains("LANC");
    parts.push(if on_air { "no ar" } else { "finalizado" }.into());
    parts.join(" · ")
}

fn describe(route: &str, props: &Value, site: &str) -> (Metadata, &'static str) {
    let data = &props["data"];
    let (title, description) = page_copy(route);
    let (mut title, mut description) = (title.to_owned(), description.to_owned());
    let path = text(&props["path"]).split('?').next().unwrap_or("/");
    let mut canonical = format!("{site}{path}");
    let mut image = format!("{site}/portal/og.webp");
    let mut kind = "website";
    let page = data["page"].as_u64().unwrap_or(1);
    if matches!(
        route,
        "/animes" | "/lancamentos" | "/generos/{slug}" | "/mangas"
    ) && page > 1
    {
        canonical.push_str(&format!("?page={page}"));
    }
    match route {
        "/animes" if page > 1 => title = format!("Animes - Página {page} — Catálogo completo"),
        "/lancamentos" if page > 1 => title = format!("Animes em lançamento - Página {page}"),
        "/generos/{slug}" => {
            let genre = text(&data["genre"]["name"]);
            title = if page > 1 {
                format!("{genre} - Página {page}")
            } else {
                genre.to_owned()
            };
            description = format!(
                "Assistir animes do gênero {genre} online em HD. Catálogo completo com {genre} legendados e dublados no AnimesIce."
            );
        }
        "/blog/{slug}" => {
            let post = &data["post"];
            title = text(&post["title"]).to_owned();
            description = text(&post["description"]).to_owned();
            kind = "article";
        }
        "/animes/{slug}" => {
            let anime = &data["anime"];
            title = text(&anime["title"]).to_owned();
            description = anime_description(anime);
            kind = "video.tv_show";
            image = format!("{canonical}/opengraph-image");
        }
        "/animes/{slug}/{number}" => {
            let episode = &data["episode"];
            let anime = &episode["anime"];
            let name = text(&anime["title"]);
            let ep = &episode["number"];
            let audio = if anime["audio"] == "DUBLADO" {
                "dublado"
            } else {
                "legendado"
            };
            title = format!("{name} — Episódio {ep}");
            description = format!(
                "Assistir {name} episódio {ep} {audio} online em HD no AnimesIce. {}",
                text(&anime["synopsis"])
            );
            kind = "video.episode";
            canonical = canonical
                .rsplit_once('/')
                .map_or(canonical.as_str(), |(prefix, _)| prefix)
                .to_owned();
            image = Url::parse(text(&episode["thumbnailUrl"]))
                .ok()
                .filter(|u| {
                    u.scheme() == "https" && u.username().is_empty() && u.password().is_none()
                })
                .map(String::from)
                .unwrap_or_else(|| format!("{canonical}/opengraph-image"));
        }
        "/mangas/{slug}" => {
            let manga = &data["manga"];
            title = text(&manga["title"]).to_owned();
            description = text(&manga["synopsis"]).to_owned();
        }
        "/sala/{slug}" => {
            let room = &data["room"];
            let anime = &data["anime"];
            let anime_slug = text(&room["animeSlug"]);
            let ep = &room["episodeNumber"];
            let ep_label = ep
                .as_u64()
                .map(|n| n.to_string())
                .or_else(|| ep.as_str().map(str::to_owned));
            if !anime_slug.is_empty() {
                let anime_title = {
                    let t = text(&anime["title"]);
                    if t.is_empty() { anime_slug } else { t }
                };
                if let Some(ep_num) = ep_label {
                    title = format!("Assistindo {anime_title} — EP {ep_num}");
                    description = format!(
                        "Entre na sala Watch Party para assistir {anime_title} EP {ep_num} sincronizado no AnimesIce."
                    );
                } else {
                    title = format!("Assistindo {anime_title} — Watch Party");
                    description = format!(
                        "Entre na sala Watch Party para assistir {anime_title} sincronizado no AnimesIce."
                    );
                }
                image = Url::parse(text(&anime["coverImage"]))
                    .ok()
                    .filter(|u| {
                        u.scheme() == "https" && u.username().is_empty() && u.password().is_none()
                    })
                    .map(String::from)
                    .unwrap_or_else(|| {
                        let encoded_slug: String =
                            url::form_urlencoded::byte_serialize(anime_slug.as_bytes())
                                .collect::<String>()
                                .replace('+', "%20");
                        format!("{site}/animes/{encoded_slug}/opengraph-image")
                    });
            } else {
                title = "Sala Watch Party".to_owned();
                description =
                    "Entre na sala para assistir anime sincronizado com amigos no AnimesIce."
                        .to_owned();
            }
        }
        _ => {}
    }
    let robots = if route == "/buscar" {
        Some("noindex, follow".to_owned())
    } else if matches!(
        route.split('/').nth(1),
        Some(
            "admin"
                | "perfil"
                | "minha-conta"
                | "configuracoes"
                | "sala"
                | "notificacoes"
                | "biblioteca"
                | "biblioteca-mangas"
                | "test-crystal"
        )
    ) {
        Some("noindex, nofollow".to_owned())
    } else {
        None
    };
    let browser_title = if title.contains("AnimesIce") || title.contains("AnimeSice") {
        title.clone()
    } else {
        format!("{title} | AnimesIce")
    };
    (
        Metadata {
            title: Some(browser_title),
            description: Some(description.chars().take(160).collect()),
            canonical: Some(canonical),
            robots,
            og_title: Some(title),
            og_image: Some(image),
            ..Metadata::default()
        },
        kind,
    )
}

pub fn metadata(mut page: Page, route: &str, props: &Value, site: &str) -> (Page, Metadata) {
    let (meta, kind) = describe(route, props, site);
    page = page
        .meta_property("og:type", kind)
        .meta_property("og:site_name", "AnimesIce")
        .meta_property("og:locale", "pt_BR")
        .meta_name("twitter:card", "summary_large_image")
        .meta_name("twitter:title", meta.og_title.as_deref().unwrap_or(TITLE))
        .meta_name(
            "twitter:description",
            meta.description.as_deref().unwrap_or(DESCRIPTION),
        )
        .meta_name(
            "twitter:image",
            meta.og_image.as_deref().unwrap_or_default(),
        );
    if kind == "article" {
        let post = &props["data"]["post"];
        page = page
            .meta_property(
                "article:published_time",
                post["publishedAt"]
                    .as_str()
                    .unwrap_or(text(&post["createdAt"])),
            )
            .meta_property("article:modified_time", text(&post["updatedAt"]));
    }
    (page, meta)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn paginated_canonical_excludes_tracking_parameters() {
        let props = json!({"path":"/animes?page=2&utm=abc", "data":{"page":2}});
        let (meta, _) = describe("/animes", &props, "https://animesice.app");
        assert_eq!(
            meta.canonical.as_deref(),
            Some("https://animesice.app/animes?page=2")
        );
        assert!(meta.title.unwrap().contains("Página 2"));
    }

    #[test]
    fn episode_shares_series_canonical_and_rejects_unsafe_thumbnail() {
        let props = json!({"path":"/animes/teste/2", "data":{"episode":{"number":2,"anime":{"title":"Teste"}, "thumbnailUrl":"javascript:alert(1)"}}});
        let (meta, kind) = describe("/animes/{slug}/{number}", &props, "https://animesice.app");
        assert_eq!(
            meta.canonical.as_deref(),
            Some("https://animesice.app/animes/teste")
        );
        assert_eq!(
            meta.og_image.as_deref(),
            Some("https://animesice.app/animes/teste/opengraph-image")
        );
        assert_eq!(kind, "video.episode");
    }

    #[test]
    fn room_share_preview_includes_anime_episode_and_safe_cover() {
        let props = json!({
            "path": "/sala/abc123",
            "data": {
                "room": { "slug": "abc123", "animeSlug": "solo-leveling", "episodeNumber": 5 },
                "anime": { "title": "Solo Leveling", "coverImage": "https://cdn.example.com/solo.jpg" }
            }
        });
        let (meta, _) = describe("/sala/{slug}", &props, "https://animesice.app");
        assert_eq!(
            meta.og_title.as_deref(),
            Some("Assistindo Solo Leveling — EP 5")
        );
        assert!(
            meta.description
                .as_deref()
                .unwrap()
                .contains("Solo Leveling EP 5")
        );
        assert_eq!(
            meta.og_image.as_deref(),
            Some("https://cdn.example.com/solo.jpg")
        );
        assert_eq!(meta.robots.as_deref(), Some("noindex, nofollow"));

        let unsafe_props = json!({
            "path": "/sala/abc123",
            "data": {
                "room": { "slug": "abc123", "animeSlug": "solo-leveling", "episodeNumber": 5 },
                "anime": { "title": "Solo Leveling", "coverImage": "javascript:alert(1)" }
            }
        });
        let (unsafe_meta, _) = describe("/sala/{slug}", &unsafe_props, "https://animesice.app");
        assert_eq!(
            unsafe_meta.og_image.as_deref(),
            Some("https://animesice.app/animes/solo-leveling/opengraph-image")
        );
    }
}
