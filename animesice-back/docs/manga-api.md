# Manga API and authorized local import contract

## Seed operacional

Configuração administrativa do sync: `GET /api/admin/mangas/sync/settings` consulta `{enabled,intervalMinutes,blockedByEnv,running,lastRunAt,lastResult}`; `PATCH` na mesma rota recebe `{enabled:boolean,intervalMinutes}` (inteiro de 15 a 1440 minutos). O padrão é habilitado a cada 60 minutos. `POST /api/admin/mangas/sync/run` com body `{}` dispara manualmente mesmo pausado; responde 409 se já estiver rodando ou se bloqueado pelo ambiente. Todas retornam o estado no mesmo formato, com `lastResult` contendo contagens `imported`, `skipped` e `failures`.

Em produção, o sync inicia após migrations e a cada minuto verifica se o intervalo configurado venceu, sem depender de `WATCHTOWER_ENABLED`. `WT_MANGA_ENABLED=false` bloqueia rotina e execução manual; em desenvolvimento requer `WATCHTOWER_ENABLED=true` e em testes nunca roda. O painel pode pausar ou disparar manualmente pelas rotas acima. O executor manual `docker exec animesice-back-app-1 npm run seed:manga` permanece disponível. O catálogo empacotado fica em `dist/manga/catalog`; `MANGA_CATALOG_DIR` opcional adiciona conteúdo autorizado por volume read-only. O sync é insert-only por capítulo: capítulos existentes não são reimportados, mesmo se as páginas do manifesto mudarem. Capítulos novos podem notificar in-app seguidores que permitem notificações SYSTEM/IN_APP. A notificação traz título e corpo com o nome da obra e o número do capítulo (`Novo capítulo N de <obra>` / `<obra> — Capítulo N: <título do capítulo> — <idioma>`) e `linkUrl` direto ao leitor: `/mangas/<slug>/ler/<chapterId>`. Metadados curados são preservados e não há scraping remoto. Falhas são tentadas no próximo ciclo sem derrubar a API.

Rollback da aplicação não remove dados importados; preserve backup do banco e assets. Custos dependem do volume de imagens e do armazenamento/egress do banco.

All paths below include the `/api` prefix. JSON is UTF-8 and dates are ISO-8601. Returned page and cover URLs use same-origin `/api/...` paths.

## Public catalog

- `GET /api/mangas?q=&genre=&language=&status=&sort=updated|popular|title&page=1` returns `{items,total,page,pageSize,genres,languages}`. Page starts at 1 (default 1), page size is 24, and default ordering is `updated` descending. Filters are applied before pagination. `popular` orders by distinct users with a follow or favorite; `title` orders ascending. Genre/language facets are derived from enabled manga metadata/chapter languages.
- `GET /api/mangas/latest-chapters?limit=12` returns an array of the most recently published enabled chapters, ordered by `publishedAt` descending. `limit` defaults to 12 and must be an integer between 1 and 24; unknown or invalid query parameters are rejected with 400 (same strict pipe as the catalog). Disabled manga/chapters and chapters without enabled pages are excluded. Each item is `{chapterId,number,title,language,pageCount,publishedAt,manga:{slug,title,coverUrl}}`, where `pageCount` counts enabled pages and `coverUrl` is the stored manga cover (first enabled page URL, or `null`). Example item: `{"chapterId":"pepper-carrot:2:pt-br","number":2,"title":"Segundo Ato","language":"pt-br","pageCount":6,"publishedAt":"2026-12-13T12:00:00.000Z","manga":{"slug":"pepper-carrot","title":"Pepper & Carrot","coverUrl":"/api/mangas/pepper-carrot/pages/p1"}}`. The route is declared before `/api/mangas/:slug` so `latest-chapters` is never captured as a slug.
- `GET /api/mangas/:slug` returns an enabled `Manga` and enabled chapters ordered by number then id. Each chapter has `pageCount`, counting enabled pages. Returns 404 when the manga is disabled, missing, or has no enabled chapters.
- `GET /api/mangas/:slug/chapters/:id` returns the enabled chapter and ordered enabled pages as `{url,width,height}`, plus `pageCount`. Manga slug must match the chapter.
- `GET /api/mangas/:slug/pages/:id` returns image bytes. Manga, chapter and page must all be enabled and the slug must match.

`Manga` fields are `slug,title,alternativeTitles,synopsis,author,artist,genres,languages,status,coverUrl,updatedAt,credits,sourceUrl,license`; optional database values may be `null`, lists are arrays. `Chapter` fields include `id,number,title,language,pageCount`. Public endpoints do not expose disabled manga, chapters, or pages. Catalog currently filters by `enabled`; title detail requires at least one enabled chapter.

Metadata detail supports `ETag` and `If-None-Match`, with `Cache-Control: public, max-age=60, must-revalidate`. Page media uses an ETag based on the stored content hash and `Cache-Control: private, no-cache, must-revalidate`, so caches revalidate each use. A matching ETag returns 304 only after the enabled-resource lookup succeeds. No `Last-Modified` header is implemented.

## Authenticated reader library

JWT is required. Library and progress responses use `Cache-Control: private, no-store`.

- `GET /api/me/mangas` returns the authenticated user's entries, ordered by entry `updatedAt` descending, including enabled manga and progress for enabled chapters. Each progress entry keeps its existing fields (`chapterId,page,completed,updatedAt`, plus ids/timestamps from the base row) and additionally carries `chapter:{number,title,pageCount}`, where `pageCount` counts the chapter's enabled pages; `page` remains a one-based current page, so reading progress is `min(page,pageCount)/pageCount`.
- `PATCH /api/me/mangas/:slug` accepts only `{favorite?:boolean,following?:boolean}` and returns the upserted entry. At least one field is required; unknown fields and `null` values are rejected. Missing/disabled manga returns 404.
- `PUT /api/me/mangas/:slug/progress` accepts `{chapterId:string,page:number}` with a one-based integer page and returns the saved progress. The chapter must be enabled and belong to the slug. Missing/disabled/mismatched chapter returns 404; a page greater than the enabled page count returns 400. Completion is set when the last enabled page is reached and is not reset by a later lower-page update. Progress is stored per chapter and updates the parent library entry timestamp.

Library changes are not staff audit events. Following entries can be used by chapter publication notifications; delivery behavior is implemented by the service's publication transaction.

## Administration

Admin routes require JWT with role `ADMIN` or `SUPERADMIN`. Mutations carry staff audit metadata. Admin responses use `Cache-Control: private, no-store`.

- `GET /api/admin/mangas` returns all manga, including disabled, with chapters ordered by number then language. Each chapter includes `pageCount` counting enabled pages only.
- `POST /api/admin/mangas` accepts `slug,title,alternativeTitles?,synopsis,author?,artist?,genres?,languages?,status,credits,sourceUrl,license` and returns the created manga without chapters.
- `PATCH /api/admin/mangas/:slug` accepts the same metadata fields partially, except slug is immutable. `languages` is accepted for compatibility and discarded; chapter language is authoritative. Supplied text lists are trimmed and deduplicated. Empty patches are rejected.
- `PATCH /api/admin/mangas/:slug/availability` accepts `{enabled:boolean}`.
- `POST /api/admin/mangas/:slug/chapters` accepts multipart fields `number,title,language,credits,sourceUrl,license` and repeated `pages` files in reading order. The server generates stable id `<slug>:<canonical-number>:<trimmed-lowercase-language>`. Reimport replaces/reconciles the chapter page set atomically and returns chapter metadata with enabled `pageCount`.
- `PATCH /api/admin/mangas/:slug/chapters/:id/availability` accepts `{enabled:boolean}`. The manga row is locked within the transaction; chapter and page availability change together, then manga cover/language metadata is refreshed.
- `DELETE /api/admin/mangas/:slug/chapters/:id` soft-disables the chapter and its pages and refreshes manga metadata. Re-enabling restores chapter pages.

DTOs reject unknown fields and `null` for optional fields. Slugs match lowercase alphanumeric segments separated by single hyphens (maximum 120 characters). Text arrays are bounded by item count and per-item length; languages use a BCP-47-shaped validation pattern. Titles, credits and licenses must contain a non-whitespace character. `sourceUrl` must be an HTTP(S) URL; it is authorization metadata only and is never fetched.

Uploads require `Content-Length`; missing, invalid, or total size over 40 MiB is rejected by a route guard before Multer buffers files. Each file is limited to 4 MiB and the request to 100 files. The service validates image signature/type, dimensions/pixel limits, nonempty chapter, and aggregate size before persistence. Supported formats and exact image validation are enforced by the manga image validator. Page bytes are stored in PostgreSQL; remote media is never downloaded.

## Local seed/import

Use `MangaService.createManga(metadata)` and `MangaService.importChapter(slug, metadata, pages)` from a Nest application context. `pages` is an iterable of `{buffer:Buffer,mime:string}` in reading order. Seed from already-local files, process one chapter at a time, and release its buffers after the call. Provide nonempty credits, HTTP(S) source URL and license. Reuse the service for persistence and idempotent chapter/page reconciliation; do not duplicate database writes or fetch remote resources. Keep provenance and license details with the local content manifest.

## Errors, throttling and operations

Validation and invalid page bounds return 400; missing, disabled, or out-of-scope manga/chapter/page resources return 404. Authentication/role failures use the guards' 401/403 responses. Global application throttling applies; a separate manga-specific media throttle is not configured here. The global throttler supplies 429 responses and `Retry-After` according to application configuration.

The migration is additive. Apply the schema migration before importing licensed local content. Rollback means reverting the application while leaving additive tables and imported bytes in place; do not drop data as part of application rollback. Plan database backups/replication for image bytes and monitor database size, upload rejection rates, media latency and global 429 rates. No production migration or import is performed by this API implementation.
