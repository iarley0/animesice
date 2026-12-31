use crate::{
    backend::Backend,
    images::{allowed_remote_image, fetch_remote_bytes},
};
use ab_glyph::{Font, FontRef, PxScale, ScaleFont, point};
use axum::{
    Extension,
    extract::Path,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use image::{
    DynamicImage, ImageReader, Limits, Rgb, RgbImage, codecs::png::PngEncoder, imageops::FilterType,
};
use serde_json::Value;
use std::{io::Cursor, path::Path as FsPath, sync::LazyLock};
use url::Url;

const WIDTH: u32 = 1200;
const HEIGHT: u32 = 630;
const MAX_BG_BYTES: usize = 4 * 1024 * 1024;
const FONT_BYTES: &[u8] = include_bytes!("IBMPlexSans-SemiBold.ttf");
static FONT: LazyLock<Option<FontRef<'static>>> =
    LazyLock::new(|| FontRef::try_from_slice(FONT_BYTES).ok());

fn blend_channel(bg: u8, fg: u8, alpha: f32) -> u8 {
    let a = alpha.clamp(0.0, 1.0);
    (bg as f32 * (1.0 - a) + fg as f32 * a)
        .round()
        .clamp(0.0, 255.0) as u8
}

fn blend_pixel(img: &mut RgbImage, x: i32, y: i32, color: [u8; 3], alpha: f32) {
    if x < 0 || y < 0 || x >= WIDTH as i32 || y >= HEIGHT as i32 || alpha <= 0.0 {
        return;
    }
    let pixel = img.get_pixel_mut(x as u32, y as u32);
    pixel.0[0] = blend_channel(pixel.0[0], color[0], alpha);
    pixel.0[1] = blend_channel(pixel.0[1], color[1], alpha);
    pixel.0[2] = blend_channel(pixel.0[2], color[2], alpha);
}

fn measure_width(text: &str, px: f32, tracking: f32) -> f32 {
    let Some(font) = FONT.as_ref() else {
        return 0.0;
    };
    let scaled = font.as_scaled(PxScale::from(px));
    let mut width = 0.0_f32;
    let mut prev = None;
    for ch in text.chars() {
        let id = font.glyph_id(ch);
        if let Some(prev_id) = prev {
            width += scaled.kern(prev_id, id) + tracking;
        }
        width += scaled.h_advance(id);
        prev = Some(id);
    }
    width
}

fn draw_text(
    img: &mut RgbImage,
    text: &str,
    x: f32,
    baseline_y: f32,
    px: f32,
    tracking: f32,
    color: [u8; 3],
) {
    let Some(font) = FONT.as_ref() else {
        return;
    };
    let scaled = font.as_scaled(PxScale::from(px));
    let mut pen_x = x;
    let mut prev = None;
    for ch in text.chars() {
        let id = font.glyph_id(ch);
        if let Some(prev_id) = prev {
            pen_x += scaled.kern(prev_id, id) + tracking;
        }
        let mut glyph = id.with_scale(PxScale::from(px));
        glyph.position = point(pen_x, baseline_y);
        if let Some(outlined) = font.outline_glyph(glyph) {
            let bounds = outlined.px_bounds();
            let ox = bounds.min.x.floor() as i32;
            let oy = bounds.min.y.floor() as i32;
            outlined.draw(|gx, gy, cov| {
                blend_pixel(img, ox + gx as i32, oy + gy as i32, color, cov);
            });
        }
        pen_x += scaled.h_advance(id);
        prev = Some(id);
    }
}

fn wrap_lines(text: &str, px: f32, max_width: f32, max_lines: usize) -> Vec<String> {
    let mut lines = Vec::new();
    let mut current = String::new();
    for word in text.split_whitespace() {
        let candidate = if current.is_empty() {
            word.to_owned()
        } else {
            format!("{current} {word}")
        };
        if measure_width(&candidate, px, 0.0) <= max_width || current.is_empty() {
            current = candidate;
        } else {
            lines.push(current);
            current = word.to_owned();
            if lines.len() + 1 == max_lines {
                break;
            }
        }
    }
    if !current.is_empty() && lines.len() < max_lines {
        lines.push(current);
    }
    if lines.is_empty() {
        lines.push("AnimesIce".to_owned());
    }
    lines
}

fn crop_cover(src: &DynamicImage) -> RgbImage {
    // Recortar primeiro evita ampliar uma faixa estreita até bilhões de pixels.
    let (sw, sh) = (src.width(), src.height());
    let w = ((sh * WIDTH + HEIGHT / 2) / HEIGHT).clamp(1, sw);
    let h = ((sw * HEIGHT + WIDTH / 2) / WIDTH).clamp(1, sh);
    src.crop_imm((sw - w) / 2, (sh - h) / 2, w, h)
        .resize_exact(WIDTH, HEIGHT, FilterType::Triangle)
        .into_rgb8()
}

fn encode_png(canvas: RgbImage) -> Result<Vec<u8>, StatusCode> {
    let mut out = Vec::new();
    let encoder = PngEncoder::new(&mut out);
    DynamicImage::ImageRgb8(canvas)
        .write_with_encoder(encoder)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(out)
}

fn render_fallback() -> Result<Vec<u8>, StatusCode> {
    let mut canvas = RgbImage::new(WIDTH, HEIGHT);
    for y in 0..HEIGHT {
        for x in 0..WIDTH {
            let t = (x as f32 / WIDTH as f32 + y as f32 / HEIGHT as f32) * 0.5;
            let r = blend_channel(8, 14, t);
            let g = blend_channel(12, 20, t);
            let b = blend_channel(18, 29, t);
            canvas.put_pixel(x, y, Rgb([r, g, b]));
        }
    }
    let label = "AnimesIce";
    let px = 54.0;
    let w = measure_width(label, px, 0.0);
    let x = ((WIDTH as f32) - w) * 0.5;
    let y = (HEIGHT as f32) * 0.54;
    draw_text(&mut canvas, label, x, y, px, 0.0, [56, 232, 218]);
    encode_png(canvas)
}

fn render_anime_card(
    title: &str,
    meta: &str,
    bg_bytes: Option<Vec<u8>>,
) -> Result<Vec<u8>, StatusCode> {
    let mut canvas = RgbImage::from_pixel(WIDTH, HEIGHT, Rgb([8, 12, 18]));

    if let Some(bytes) = bg_bytes {
        let mut limits = Limits::default();
        limits.max_image_width = Some(4096);
        limits.max_image_height = Some(4096);
        limits.max_alloc = Some(32 * 1024 * 1024);
        if let Ok(reader) = ImageReader::new(Cursor::new(&bytes)).with_guessed_format() {
            let mut reader = reader;
            reader.limits(limits);
            if let Ok(decoded) = reader.decode() {
                let bg = crop_cover(&decoded);
                for y in 0..HEIGHT {
                    for x in 0..WIDTH {
                        let p = bg.get_pixel(x, y);
                        blend_pixel(&mut canvas, x as i32, y as i32, p.0, 0.28);
                    }
                }
            }
        }
    }

    // Gradiente horizontal idêntico ao OpengraphImage original: 0.96 -> 0.85 (45%) -> 0.35 (100%)
    for x in 0..WIDTH {
        let t = x as f32 / WIDTH as f32;
        let alpha = if t <= 0.45 {
            0.96 - (0.96 - 0.85) * (t / 0.45)
        } else {
            0.85 - (0.85 - 0.35) * ((t - 0.45) / 0.55)
        };
        for y in 0..HEIGHT {
            blend_pixel(&mut canvas, x as i32, y as i32, [7, 11, 18], alpha);
        }
    }

    let padding = 56.0_f32;
    let bottom = HEIGHT as f32 - 56.0;
    let meta_px = 24.0;
    let title_px = 60.0;
    let eyebrow_px = 18.0;

    let truncated = if title.chars().count() > 60 {
        let mut s: String = title.chars().take(57).collect();
        s.push('…');
        s
    } else {
        title.to_owned()
    };
    let lines = wrap_lines(&truncated, title_px, 920.0, 2);
    let line_height = title_px * 1.15;

    let meta_y = if meta.is_empty() {
        bottom
    } else {
        bottom - 6.0
    };
    let title_bottom_y = if meta.is_empty() {
        bottom - 6.0
    } else {
        meta_y - 34.0
    };
    let title_first_y = title_bottom_y - ((lines.len().saturating_sub(1)) as f32 * line_height);
    let eyebrow_y = title_first_y - title_px - 16.0;

    draw_text(
        &mut canvas,
        "ANIMESICE",
        padding,
        eyebrow_y,
        eyebrow_px,
        2.5,
        [56, 232, 218],
    );
    for (idx, line) in lines.iter().enumerate() {
        draw_text(
            &mut canvas,
            line,
            padding,
            title_first_y + (idx as f32 * line_height),
            title_px,
            -0.5,
            [241, 245, 249],
        );
    }
    if !meta.is_empty() {
        draw_text(
            &mut canvas,
            meta,
            padding,
            meta_y,
            meta_px,
            0.4,
            [148, 163, 184],
        );
    }

    encode_png(canvas)
}

async fn load_background(backend: &Backend, anime: &Value) -> Option<Vec<u8>> {
    for field in ["bannerImage", "coverImage"] {
        let Some(raw) = anime[field]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        if raw.starts_with('/') {
            if raw.contains(['?', '#', '\\', '\0']) || raw.split('/').any(|s| s == ".." || s == ".")
            {
                continue;
            }
            if let Ok(public_root) = FsPath::new("public").canonicalize()
                && let Ok(target) = public_root.join(raw.trim_start_matches('/')).canonicalize()
                && target.starts_with(&public_root)
                && let Ok(meta) = tokio::fs::metadata(&target).await
                && meta.len() <= MAX_BG_BYTES as u64
                && let Ok(bytes) = tokio::fs::read(&target).await
            {
                return Some(bytes);
            }
        } else if let Ok(url) = Url::parse(raw)
            && allowed_remote_image(&url)
            && let Some(bytes) = fetch_remote_bytes(&backend.client, url, MAX_BG_BYTES).await
        {
            return Some(bytes);
        }
    }
    None
}

fn format_meta(anime: &Value) -> String {
    let mut parts = Vec::new();
    if let Some(rating) = anime["rating"]
        .as_f64()
        .filter(|r| r.is_finite() && *r > 0.0)
    {
        parts.push(format!("★ {rating:.2}"));
    }
    if let Some(year) = anime["year"].as_u64() {
        parts.push(year.to_string());
    }
    if let Some(fmt) = anime["format"].as_str().filter(|s| !s.is_empty()) {
        parts.push(fmt.to_owned());
    }
    parts.push(
        if anime["audio"] == "DUBLADO" {
            "Dublado"
        } else {
            "Legendado"
        }
        .to_owned(),
    );
    parts.join("  ·  ")
}

pub async fn image(Extension(backend): Extension<Backend>, Path(slug): Path<String>) -> Response {
    let valid = !slug.is_empty()
        && !slug.contains(['/', '\\', '\0'])
        && !matches!(slug.as_str(), "." | "..");
    let encoded: String = url::form_urlencoded::byte_serialize(slug.as_bytes()).collect();
    let anime = if valid {
        backend.get(&format!("/anime/{encoded}"), 86400).await
    } else {
        None
    };

    let (cache, bytes) = match anime {
        Some(anime) if anime["title"].as_str().is_some_and(|t| !t.is_empty()) => {
            let title = anime["title"].as_str().unwrap_or("AnimesIce").to_owned();
            let meta = format_meta(&anime);
            let bg = load_background(&backend, &anime).await;
            let rendered =
                tokio::task::spawn_blocking(move || render_anime_card(&title, &meta, bg)).await;
            match rendered {
                Ok(Ok(png)) => (
                    "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
                    png,
                ),
                _ => {
                    return (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        [(header::CACHE_CONTROL, "no-store")],
                    )
                        .into_response();
                }
            }
        }
        _ => match tokio::task::spawn_blocking(render_fallback).await {
            Ok(Ok(png)) => ("no-store", png),
            _ => {
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    [(header::CACHE_CONTROL, "no-store")],
                )
                    .into_response();
            }
        },
    };

    (
        [
            (header::CONTENT_TYPE, "image/png"),
            (header::CACHE_CONTROL, cache),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        bytes,
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cover_resize_only_samples_the_center_crop() {
        for (w, h) in [(40, 4096), (4096, 21)] {
            let mut src = RgbImage::new(w, h);
            let x = (w - 40) / 2;
            let y = (h - 21) / 2;
            for row in y..y + 21 {
                for col in x..x + 40 {
                    src.put_pixel(col, row, Rgb([255; 3]));
                }
            }
            let cover = crop_cover(&DynamicImage::ImageRgb8(src));
            assert_eq!(cover.dimensions(), (WIDTH, HEIGHT));
            assert_eq!(cover.get_pixel(0, 0).0, [255; 3]);
        }
    }

    #[test]
    fn renders_valid_1200x630_png_for_fallback_and_anime() {
        let fallback = render_fallback().unwrap();
        assert!(fallback.starts_with(b"\x89PNG\r\n\x1a\n"));
        let dec = image::load_from_memory(&fallback).unwrap();
        assert_eq!((dec.width(), dec.height()), (1200, 630));

        let card = render_anime_card(
            "Sousou no Frieren: Além da Jornada — Título Muito Longo Para Testar Quebra de Linha",
            "★ 9.15  ·  2023  ·  TV  ·  Legendado",
            None,
        )
        .unwrap();
        assert!(card.starts_with(b"\x89PNG\r\n\x1a\n"));
        let dec_card = image::load_from_memory(&card).unwrap();
        assert_eq!((dec_card.width(), dec_card.height()), (1200, 630));
    }
}
