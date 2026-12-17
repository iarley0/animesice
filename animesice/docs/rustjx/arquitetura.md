# Arquitetura do AnimesIce sobre RustJX

## Visão geral

Após a migração, o frontend do AnimesIce é composto por dois blocos principais:

1. **Servidor nativo em Rust (`server/`)**: construído sobre **Axum `0.8`**, **Tokio**, **`rustjx` `0.3.0`** e **`v8` `158.0.0`** (com dados ICU 78 embutidos via `deno_core_icudata`). Atende HTTP diretamente em produção a partir de um único executável (`./animesice`) acompanhado dos diretórios estáticos `dist/chunks/` e `public/`.
2. **Camada de interface em React 19 (`app/`, `src/`)**: preserva exatamente os componentes, páginas, estilos Tailwind CSS 4, hooks, animações (GSAP, Motion, Lenis) e engines WebGL/Canvas (Three.js, PixiJS, OGL), substituindo apenas os pontos de integração do framework pelos adaptadores em `src/runtime/`.

Em produção **não existe processo Node.js, Bun ou Next.js**: JavaScript/Node/Bun são utilizados apenas em build-time (ou em desenvolvimento via `scripts/dev.mjs`).

```text
Navegador ──▶ Axum Router (server/main.rs)
                ├─ CatchPanicLayer (camada mais externa)
                ├─ policy middleware (redirects canônicos/temporadas, CSP, segurança, cache)
                ├─ CompressionLayer (gzip / brotli)
                ├─ GET /healthz
                ├─ /api/* nativos em Rust (stream-source, anime-cover, skip-times, admin/*, image)
                ├─ /robots.txt, /sitemap.xml, /blog/rss, /animes/{slug}/opengraph-image
                ├─ /chunks/* (ServeDir dist/chunks — ESM immutable)
                └─ public/* (ServeDir public) ──fallback──▶ RustJX Pages + document middleware
                                                                ├─ V8 Snapshot Workers (SSR síncrono pt-BR + ICU)
                                                                ├─ JSON SPA (Accept: application/vnd.rustjx.page+json)
                                                                └─ Backend client (reqwest -> NestJS API /api/*)
```

---

## Camada de servidor (`server/`)

### `server/main.rs` — Inicialização, middleware HTTP e ciclo de vida
- **Workers V8 com snapshot + ICU**: inicializa `deno_core_icudata::ICU_DATA` para formatação `Intl` (`pt-BR`), cria até `min(cores, 8)` workers com snapshot compartilhado (`with_v8_snapshot_workers`), concorrência de páginas `workers * 8` e fila limitada a `128` requisições pendentes com timeout de `5s` (`page_queue`).
- **TCP e performance**: configura `TCP_NODELAY` nas conexões aceitas via `axum::serve::ListenerExt::tap_io`, evitando atrasos de ~40ms de Nagle + Delayed ACK no carregamento paralelo dos chunks ESM e assets comprimidos.
- **Resiliência e logs estruturados**:
  - Logs estruturados em JSON (`tracing_subscriber::fmt().json()`) utilizando `SilentBrokenPipeStdout` para impedir panics se stdout/pipe for fechado externamente.
  - `CatchPanicLayer` envolve tanto os handlers internos quanto o middleware `policy` em camadas separadas (garantindo que até mesmo panics inesperados recebam CSP, cabeçalhos de segurança e `Cache-Control: no-store`).
- **Middleware `document`**:
  - Eleva `<link rel="stylesheet" href="/assets/rustjx-v1-*.css">` imediatamente após `<meta name="viewport" content="width=device-width, viewport-fit=cover">` antes dos scripts inline críticos (prevenindo FOUC/CLS).
  - Injeta `dist/head.html` (metas de verificação, fontes `woff2` em preload, scripts `intro-bootstrap`, `monetag-bootstrap`, `chunk-recovery` e JSON-LD).
  - Lê `dist/chunks-manifest.json` e injeta `<link rel="modulepreload">` específicos da rota atual (`CHUNK_MANIFEST.views`), trocando o `<script defer src="/assets/rustjx-v1-*.js">` clássico do RustJX por `<script type="module" src="/chunks/entry-*.js">`.
- **Encerramento gracioso e healthcheck**:
  - CLI `./animesice --healthcheck` faz `GET http://127.0.0.1:${PORT:-3000}/healthz` com timeout de `3s` e sai com código `0` em `200 ok` (permite `HEALTHCHECK` em imagens mínimas sem `curl`/`wget`).
  - Ouve `SIGINT` e `SIGTERM`, encerra streams do `Revalidator` (`revalidator.close_streams()`) e drena requisições ativas com deadline de `30s`.

### `server/pages.rs` — Data loaders e renderização SSR
- Implementa loaders assíncronos por rota utilizando `Backend` (`reqwest` com pool `16` conexões ociosas por host, timeout de `8s` por tentativa e até 3 tentativas para erros transitórios `429`/`500`/`502`/`503`/`504`, sem seguir redirects automaticamente).
- Busca dados em paralelo com `tokio::join!` nas páginas compostas (`/inicio`, `/buscar`, `/animes/{slug}`, `/animes/{slug}/{number}` e `/mangas`).
- Valida segmentos de URL (`safe_segment`, `parse_episode_number`) e paginação (`parse_page`, redirecionando páginas fora dos limites ou `/animes/foo-2nd-season` de forma equivalente ao Next.js).
- Emite HTTP `404` real (`page.not_found()`) quando recursos obrigatórios (`/animes/{slug}`, `/generos/{slug}`, `/mangas/{slug}`, `/blog/{slug}`) não existem.
- Isola cache estritamente por sensibilidade da rota:
  - Rotas públicas sem query personalizada recebem `session_independent()` + `Cache-Control: public, s-maxage=..., stale-while-revalidate=...`.
  - `/buscar`, `/aleatorio`, `/mangas` e `/mangas/{slug}` usam `no-store`.
  - Rotas privadas/admin/autenticadas usam `private, no-store`.
  - Respostas com `Set-Cookie`, `private`, `no-store` ou `no-cache` vindas da API nunca são armazenadas no cache em memória de `Backend` (limitado a `128` chaves e `512 KiB` por entrada).

### `server/api/` — Route handlers nativos em Rust
- **`server/api.rs` (`GET /api/stream-source`)**: valida slug e episódio, exige cookie `access_token` e mesma origem (`Origin`/`Sec-Fetch-Site`) quando `refresh=1`, com timeout estendido de `65s` para extração síncrona forçada e proxy de `/stream/source/async` no modo padrão (`Cache-Control: public, s-maxage=300, stale-while-revalidate=300` somente quando já há `src` e sem `refresh=1`; `no-store` em jobs `202` ou falhas).
- **`server/api/cover.rs` (`GET /api/anime-cover/{slug}`)**: valida slug e URLs externas em HTTPS estrito contra hosts esperados (`meusanimes.blog`, `cdn.myanimelist.net`), verificando que `source` pertence ao anime/episódio no backend antes de servir ou resolver via MAL.
- **`server/api/skip.rs` (`GET /api/skip-times`)**: resolve `mal_id` via AniList GraphQL (`https://graphql.anilist.co`) quando necessário e consulta os intervalos no AniSkip (`https://api.aniskip.com`) com timeout `UPSTREAM_TIMEOUT = 4s` e leitura limitada (`8 MiB` via `backend::read_json`), sanitiza/ordena/deduplica intervalos, aplica cache em memória limitado (`MAX_CACHE_ENTRIES = 1_000`) e rate limiting por IP (`60 req / 60s`, até `2_000` entradas).
- **`server/api/admin.rs`**:
  - `POST /api/admin/revalidate` e `POST /api/blog/revalidate`: validam sessão `ADMIN`/`SUPERADMIN` diretamente em `${api}/user/me` (nunca confiam em cookies no cliente) e bloqueiam requisições cross-origin (`Origin`/`Sec-Fetch-Site`), limpando o cache do `Backend` e acionando `revalidator.revalidate_all()`.
  - `GET/PUT /api/admin/gacha/anim-source`: restrito a `SUPERADMIN`; valida a fonte recebida via `src/lib/validate-roll-stage-source.ts` (timeout `5s`) e grava atomicamente quando executado em ambiente de desenvolvimento/preview com código-fonte e `bun` disponíveis, retornando `501` em containers de produção mínimos.

### `server/images.rs` — Otimizador de imagens (`GET /api/image`)
- Substitui `next/image` no servidor: valida larguras permitidas (`ALLOWED_WIDTHS`), qualidade (`1..=100`), resolve arquivos locais apenas sob prefixos estáticos permitidos dentro de `public/` (canonicalização anti path traversal), e restringe imagens remotas a uma allowlist explícita em `HTTPS` sem porta customizada ou credenciais.
- Limita downloads a `10 MiB`, bloqueia SVG e GIF na decodificação, aplica limites de memória do decoder (`8192x8192`, `64 MiB` max alloc), limita concorrência de resize com semáforo (`6` permissões) em `spawn_blocking`, preserva alfa como PNG ou codifica JPEG, e mantém cache FIFO de `64` entradas / `16 MiB`.

### `server/seo.rs`, `server/seo/feeds.rs` e `server/seo/og.rs`
- **`server/seo.rs`**: gera título, descrição (truncada em 160 chars), URL canônica sem parâmetros de rastreamento, `robots` (`noindex, follow` em `/buscar`; `noindex, nofollow` em `/admin`, `/perfil`, `/minha-conta`, `/configuracoes`, `/sala`, `/notificacoes`, `/biblioteca`, `/biblioteca-mangas`, `/test-crystal`), Open Graph e Twitter Cards para todas as rotas.
- **`server/seo/feeds.rs`**: serve `/robots.txt`, `/sitemap.xml` (com timeout de `30s`, paginação até 50 páginas do catálogo, gêneros e posts, e escaping XML) e `/blog/rss` (com fallback embutido `dist/legacy-blog.json`).
- **`server/seo/og.rs`**: gera dinamicamente PNG `1200x630` para `/animes/{slug}/opengraph-image` em Rust puro usando `image` + `ab_glyph` com a fonte `IBM Plex Sans SemiBold` embutida e capa do anime como fundo (quando em `public/` ou host permitido).

---

## Pipeline de build e bundling (`scripts/bundle.mjs`)

1. **Descoberta única de rotas**: percorre `app/**/page.tsx` e `app/not-found.tsx`, remove route groups `(...)`, converte `[param]` → `{param}`, coleta a cadeia de `layout.tsx` de cada página e gera o arquivo Rust `dist/routes.rs` além dos casos de renderização do servidor e cliente.
2. **Bundle SSR (`dist/server.js`)**: gerado em `IIFE` (`es2020`) para o engine V8 puro, com `src/runtime/ssr-polyfills.ts`, `react-dom/server` (`react-dom-server-legacy.browser.production.js`) e `serverBrowserStubs` (substituindo pacotes que dependem de WebGL/DOM/WebSockets no SSR: `three`, `pixi.js`, `hls.js`, `ogl`, `lenis`, `gsap`, `sucrase`, `socket.io-client` e engines visuais locais).
3. **Bundle Client (`dist/chunks/`)**: gerado em **ES2022 ESM com `splitting: true`** (`entry-*.js` + chunks por rota e chunks compartilhados), exportando `dist/chunks-manifest.json` para `<link rel="modulepreload">` por rota e `dist/client.js` como bootstrap fallback que dispara `animesice:chunk-error` em caso de falha de carregamento.
4. **Estilos (`dist/style.css`)**: compila `app/globals.css` com `@tailwindcss/postcss`, deduplica CSS modular extraído pelo esbuild e minifica com `esbuild.transform({ loader: "css", minify: true })`.
5. **Metadados & Head**: avalia `src/runtime/head.tsx` para gerar `dist/head.html` e extrai `dist/legacy-blog.json` e `dist/public.json`.

---

## Camada de runtime no cliente (`src/runtime/`)

- **`navigation.tsx`** provê `NavigationProvider`, `usePathname()`, `useSearchParams()`, `useRouter()`, `updateQuery()`, `prefetchPage()` e `startNavigation()`. Navegações entre rotas buscam o JSON via `Accept: application/vnd.rustjx.page+json`, validam origem e `buildId`, atualizam a árvore React via `flushSync(() => root.render(...))`, substituem as tags `[data-rustjx-head]` e ajustam o foco no `<h1>` principal. A SPA renderiza a página de erro quando recebe JSON RustJX com status `404`, `502` ou `503`. Respostas incompatíveis e outros erros HTTP levam a uma navegação completa. O histórico sincroniza `useSearchParams()` com `pushState` e `replaceState`. O checkout usa `updateQuery()` para manter o PIX em memória enquanto consulta o status.
- **`link.tsx`**: equivalente do `next/link` com prefetch opcional e suporte completo a modificadores de teclado/botão do mouse, `target` e links externos.
- **`image.tsx`**: preserva a API de `<Image>` (inclusive `fill`, `priority`, `placeholder="blur"`, `blurDataURL`, `sizes` e fallback direto em erro de `/api/image`), verificando `imgRef.current.complete && imgRef.current.naturalWidth > 0` após hidratação para remover o fundo de blur em imagens já carregadas pelo SSR.
- **`dynamic.tsx`**: implementa `dynamic(loader, { ssr: false, loading })` sobre `React.lazy` + `Suspense` com montagem apenas pós-hidratação.
- **`head.tsx`**: concentra metas globais, fontes em preload, script de introdução, loader do Monetag (respeitando cookie cosmético `animesice_adfree=1`), script de recuperação de chunks (`chunk-recovery`) e JSON-LD (`WebSite` + `Organization`).
- **`error-boundary.tsx`**: boundary de rota compatível com `app/error.tsx` (reset automático em troca de `resetKey`).
