use super::{Backend, cross_origin, error, json_response, read_json};
use axum::{
    Extension,
    body::Bytes,
    http::{HeaderMap, StatusCode, Uri, header},
    response::Response,
};
use rustjx::Revalidator;
use serde::Deserialize;
use serde_json::{Value, json};
use std::{io, process::Stdio, time::Duration};
use tokio::{fs, io::AsyncWriteExt, process::Command, sync::Mutex, time::timeout};

const ENGINE: &str = "src/components/gacha/roll-stage-engine.js";
const MAX_SOURCE_BYTES: usize = 400_000;
static SAVING: Mutex<()> = Mutex::const_new(());

enum Permission {
    Revalidate,
    EditSource,
}

async fn authorize(
    backend: &Backend,
    headers: &HeaderMap,
    permission: Permission,
) -> Result<(), Response> {
    let unauthorized = || error(StatusCode::UNAUTHORIZED, "Não autorizado.");
    let cookie = headers
        .get(header::COOKIE)
        .filter(|cookie| !cookie.is_empty())
        .ok_or_else(unauthorized)?;
    if cross_origin(headers, &backend.site) {
        return Err(error(StatusCode::FORBIDDEN, "Origem inválida."));
    }
    let unavailable = || error(StatusCode::BAD_GATEWAY, "Falha ao verificar as permissões.");
    let response = backend
        .client
        .get(format!("{}/user/me", backend.api))
        .header(header::COOKIE, cookie)
        .send()
        .await
        .map_err(|_| unavailable())?;
    match response.status() {
        StatusCode::UNAUTHORIZED => return Err(unauthorized()),
        StatusCode::FORBIDDEN => return Err(error(StatusCode::FORBIDDEN, "Sem permissão.")),
        status if !status.is_success() => return Err(unavailable()),
        _ => {}
    }
    let user = read_json(response).await.ok_or_else(unavailable)?;
    match user["role"].as_str() {
        Some("SUPERADMIN") => Ok(()),
        Some("ADMIN") if matches!(permission, Permission::Revalidate) => Ok(()),
        _ => Err(error(
            StatusCode::FORBIDDEN,
            if matches!(permission, Permission::EditSource) {
                "Apenas SUPERADMIN edita o arquivo da animação."
            } else {
                "Sem permissão."
            },
        )),
    }
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct Invalidation {
    tags: Vec<String>,
    slug: Option<String>,
}

pub async fn revalidate(
    Extension(backend): Extension<Backend>,
    Extension(revalidator): Extension<Revalidator>,
    headers: HeaderMap,
    uri: Uri,
    body: Bytes,
) -> Result<Response, Response> {
    authorize(&backend, &headers, Permission::Revalidate).await?;
    let reply = if uri.path() == "/api/blog/revalidate" {
        json!({"revalidated": true})
    } else {
        let input = if body.is_empty() {
            Invalidation::default()
        } else {
            serde_json::from_slice(&body)
                .map_err(|_| error(StatusCode::BAD_REQUEST, "Corpo inválido."))?
        };
        json!({"revalidated": true, "slug":input.slug, "tags":input.tags})
    };
    // As listas, metadados e o sitemap compartilham dados entre rotas.
    backend.invalidate().await;
    revalidator.revalidate_all();
    Ok(json_response(StatusCode::OK, reply, "no-store"))
}

fn unavailable() -> Response {
    error(
        StatusCode::NOT_IMPLEMENTED,
        "Este servidor não tem o repositório de desenvolvimento montado.",
    )
}

pub async fn read(
    Extension(backend): Extension<Backend>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    authorize(&backend, &headers, Permission::EditSource).await?;
    let source = fs::read_to_string(ENGINE)
        .await
        .map_err(|_| unavailable())?;
    Ok(json_response(
        StatusCode::OK,
        json!({"path":ENGINE, "source":source}),
        "no-store",
    ))
}

// O editor local usa o mesmo validador Sucrase do preview, sem executar a fonte recebida.
async fn validate(source: &str) -> io::Result<std::process::Output> {
    let mut child = Command::new("bun")
        .args([
            "--eval",
            r#"
            import {validateRollStageSource} from './src/lib/validate-roll-stage-source.ts';
            try { validateRollStageSource(await Bun.stdin.text()); }
            catch (e) { console.error(e.message); process.exit(1); }
        "#,
        ])
        .stdin(Stdio::piped())
        .stderr(Stdio::piped())
        .stdout(Stdio::null())
        .kill_on_drop(true)
        .spawn()?;
    child
        .stdin
        .take()
        .ok_or(io::ErrorKind::BrokenPipe)?
        .write_all(source.as_bytes())
        .await?;
    child.wait_with_output().await
}

async fn save(source: &str) -> io::Result<()> {
    let temp = format!("{ENGINE}.{}.tmp", std::process::id());
    let mut file = fs::File::create_new(&temp).await?;
    let result = async {
        file.write_all(source.as_bytes()).await?;
        file.sync_all().await?;
        fs::rename(&temp, ENGINE).await
    }
    .await;
    if result.is_err()
        && let Err(error) = fs::remove_file(temp).await
        && error.kind() != io::ErrorKind::NotFound
    {
        tracing::warn!(kind = ?error.kind(), "Falha ao limpar temporário da animação");
    }
    result
}

pub async fn write(
    Extension(backend): Extension<Backend>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Response, Response> {
    authorize(&backend, &headers, Permission::EditSource).await?;
    let input: Value = serde_json::from_slice(&body).unwrap_or_default();
    let source = input["source"].as_str().ok_or_else(|| {
        error(
            StatusCode::BAD_REQUEST,
            "Corpo precisa de { source: string }.",
        )
    })?;
    if source.len() > MAX_SOURCE_BYTES {
        return Err(error(
            StatusCode::PAYLOAD_TOO_LARGE,
            "Arquivo acima de 400000 bytes.",
        ));
    }
    if !fs::try_exists(ENGINE).await.unwrap_or(false) {
        return Err(unavailable());
    }
    let _guard = SAVING
        .try_lock()
        .map_err(|_| error(StatusCode::CONFLICT, "Uma gravação já está em andamento."))?;
    let output = timeout(Duration::from_secs(5), validate(source))
        .await
        .map_err(|_| error(StatusCode::REQUEST_TIMEOUT, "Tempo de validação excedido."))?
        .map_err(|_| unavailable())?;
    if !output.status.success() {
        return Err(error(
            StatusCode::UNPROCESSABLE_ENTITY,
            String::from_utf8_lossy(&output.stderr).trim(),
        ));
    }
    save(source).await.map_err(|_| unavailable())?;
    Ok(json_response(
        StatusCode::OK,
        json!({"path":ENGINE, "bytes":source.len()}),
        "no-store",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Router, routing::get};

    #[tokio::test]
    async fn auth_outage_is_not_a_rejected_session() {
        let app = Router::new().route(
            "/api/user/me",
            get(|| async { StatusCode::SERVICE_UNAVAILABLE }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let backend = Backend::new(
            &format!("http://{}", listener.local_addr().unwrap()),
            String::new(),
        )
        .unwrap();
        tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        let mut headers = HeaderMap::new();
        headers.insert(header::COOKIE, "session=mock".parse().unwrap());
        assert_eq!(
            authorize(&backend, &headers, Permission::EditSource)
                .await
                .unwrap_err()
                .status(),
            StatusCode::BAD_GATEWAY
        );
    }
}
