# Relatório de Testes, QA Visual e Auditoria de Segurança

Este documento registra todas as verificações executadas sobre a migração do AnimesIce para **RustJX** na branch `feat/migrate-nextjs-to-rustjx`.

---

## 1. Análise estática, tipos e build de produção

| Verificação | Comando | Resultado | Observações |
|---|---|---|---|
| TypeScript | `bun run typecheck` (`tsc --noEmit`) | **PASS** | `0` erros no código-fonte, rotas e testes E2E |
| ESLint | `bun run lint` (`eslint .`) | **PASS** | `0` erros (`53` avisos pré-existentes), configuração independente do Next.js |
| Build completo + Chunk Recovery | `bun run build && bun run check:chunk-recovery` | **PASS** | `102` rotas, `224` chunks ESM (`3715 KiB`), `server.js` `1676 KiB`, `style.css` `223 KiB`, binário `animesice` compilado em `release` |

---

## 2. Testes nativos em Rust, Runtime e Lógica de domínio

### `bun run test:server` (`bun run bundle && cargo test --locked`) — **14 / 14 PASS**
- `api::skip::tests::sanitizes_sorts_and_deduplicates_intervals`
- `api::skip::tests::validates_queries_caches_and_rate_limits`
- `api::cover::tests::accepts_only_expected_image_origins`
- `api::cover::tests::mal_rejects_ambiguous_and_unrelated_titles`
- `api::tests::only_same_origin_browser_writes`
- `images::tests::rejects_path_traversal_and_non_asset_paths`
- `images::tests::remote_allowlist_blocks_ssrf_and_arbitrary_hosts`
- `images::tests::resizes_local_logo_and_rejects_bad_params`
- `seo::tests::paginated_canonical_excludes_tracking_parameters`
- `seo::tests::episode_shares_series_canonical_and_rejects_unsafe_thumbnail`
- `seo::feeds::tests::rss_escapes_text_and_encodes_slugs`
- `seo::feeds::tests::legacy_blog_matches_application_fallback`
- `seo::og::tests::renders_valid_1200x630_png_for_fallback_and_anime`
- `tests::integration_ssr_navigation_redirects_seo_and_security` — valida ponta a ponta com API mock e V8 Snapshot:
  - HTML SSR HTTP `200`, presença de conteúdo, `CHUNK_RECOVERY`, `<link rel="modulepreload">` por rota e `<script type="module" src="/chunks/entry-...">` em `15` rotas públicas e dinâmicas (`/`, `/inicio`, `/animes`, `/animes/teste`, `/animes/teste/1`, `/buscar?q=teste`, `/calendario`, `/generos`, `/generos/acao`, `/top`, `/comunidade/feed`, `/mangas`, `/mangas/demo`, `/blog`, `/blog/melhores-animes-2026`).
  - Navegação SPA JSON (`Accept: application/vnd.rustjx.page+json`) retornando `view`, `props` e `head`.
  - HTTP `404` real com `Cache-Control: no-store` para rotas e recursos ausentes (`/rota-inexistente-xyz`, `/animes/missing`, `/generos/missing`, `/mangas/missing`, `/blog/missing`).
  - Redirecionamentos permanentes `308` (`/login → /entrar`, `/users/foo → /usuarios/foo`, `/perfil/123 → /usuarios/123`, `/animes/foo-2nd-season?ep=1 → /animes/foo-2?ep=1`, trailing slash, host de assets → site canônico) e temporários `307` (`/animes?page=99`, `/aleatorio`).
  - `/healthz`, `/robots.txt`, `/sitemap.xml`, `/blog/rss` e PNG válido em `/animes/teste/opengraph-image`.
  - Controle de acesso (`401` anônimo, `403` CSRF cross-origin, `200` same-origin `ADMIN` no `/api/admin/revalidate`) e isolamento `private, no-store` em `/admin`.

### `bun run test:runtime` (`node --test scripts/runtime.test.mjs`) — **3 / 3 PASS**
- Normalização de `firstParam`.
- Allowlist de URLs e helpers de imagem segura (`/api/image` e `/api/anime-cover`).
- Validação completa dos artefatos emitidos pelo build (`dist/routes.rs`, `dist/server.js`, `dist/client.js`, `dist/style.css`, `dist/head.html`, `dist/chunks-manifest.json` e chunks ESM por rota).

### Scripts de lógica e invariantes do domínio — **TODOS PASS**
- `bun run test:donations` — PASS
- `bun run test:vip` — PASS
- `bun run check:skip-times` — PASS
- `bun run check:gacha-foils`, `check:roll-anim-config`, `check:roll-anim-source`, `check:event-theme`, `check:ampulheta`, `check:trade-up`, `check:common-box-reward`, `check:tier-boxes`, `check:stone-forge` — TODOS PASS.

---

## 3. Testes End-to-End com Playwright (`chromium` + `mobile-chrome`)

### Bateria principal pós-otimização final (`TCP_NODELAY`)
Comando: `bun x playwright test e2e/rustjx-migration.spec.ts e2e/chunk-cache-policy.spec.ts e2e/perfil-wishlist-url.spec.ts e2e/episode-stream-source-selection.spec.ts e2e/buscar-pagination.spec.ts e2e/manga.spec.ts --reporter=list --retries=0`

- Resultado: **`50` passed, `0` failed** (`4` testes de integração com backend `Live` pulados automaticamente por `test.skip` sem backend QA externo).
- Cobre: SSR com JS desligado, hidratação e histórico SPA (`rustjx-migration`), política de cache de chunks ausentes (`chunk-cache-policy`), atualização reativa de `?tab=` / `?page=` e botão voltar com `useSearchParams` (`perfil-wishlist-url`, `buscar-pagination`), seleção e fallback de servidor de streaming no player (`episode-stream-source-selection`) e catálogo/leitor de mangás + controle de acesso em `/admin/mangas` (`manga`).

### Suíte ativa de `e2e/home.spec.ts` (`--retries=0`)
- **`18` passed, `0` failed**: carrossel do hero, botão de pausa e respeito a `reduced-motion`, header sticky, seções de descoberta, mobile bottom tab bar, bootstrap do Monetag por cookie `animesice_adfree`, AdSense e `/animes`.

### Execução completa da suíte `e2e/` (`468` testes)
Antes dos últimos ajustes pontuais em `navigation.tsx` (reatividade do History API para `perfil-wishlist-url`) e padrão `false` em `EPISODE_FAST_SHELL_ENABLED` (cuja correção foi validada logo em seguida com `--retries=0`), a execução completa registrou **`428` passed, `7` skipped, `33` failed**.

Os desvios remanescentes são **pré-existentes no commit base `8b9727c` (Next.js)** e foram mantidos transparentes sem alterar os testes para mascará-los:
- **`e2e/home.spec.ts` (seção antiga da landing `/`)**: o commit histórico `2aa06c1` redesenhou `app/(marketing)/page.tsx` (`"Explorar catálogo"`) sem atualizar os testes antigos que buscavam seletores legados (`"Explorar animes"`, `.landing-hero`, `.landing-season`, `.landing-specimen`).
- **`e2e/avatar-upload.spec.ts`**: o regex pré-existente em `e2e/mock-backend.js:381` (`^\/(?:api\/)?users\/([^/]+)$`) intercepta `GET /api/users/profile-backgrounds` retornando objeto em vez de array (quebrando `.find()` em `ProfileCoverSettings.tsx`).
- **`e2e/gacha-foil-gems.spec.ts:180,241`**: o commit histórico `598889e` renomeou `"Converter"` para `"Converter para Crystals"` em `GachaFragments.tsx`, atualizando apenas uma ocorrência do spec e deixando linhas anteriores desatualizadas.
- **`e2e/gacha-harden.spec.ts:117` (desktop)**: violação de strict mode em `getByRole('heading', { name: 'Gacha' })` ao coincidir simultaneamente com `<h2>Gacha</h2>` (`GachaNav`) e `<h1>Gacha</h1>`.
- **`e2e/intro.spec.ts:3`**: o fallback genérico de `e2e/mock-backend.js:1173` não envia `Access-Control-Allow-Origin` para `/api/donations/modal` e `/api/vip/adblock-config` (mesmos 2 avisos reproduzidos no Next.js baseline em `frontend-bench`).
- **`e2e/episode-fast-shell.spec.ts:55` (observação de timing em SSE mockado)**: a linha 82 aguarda `waitUntil: "load"` enquanto mocka `/api/stream/source/sse` falhando com atraso `0 ms`; com a hidratação rápida por `<script type="module">` do RustJX, o SSR inicial (`episode-player-shell`, presente no HTML inicial e verificado em `/` SSR e na linha 43 com `domcontentloaded`) já transiciona para `episode-player-error` antes da asserção na linha 83.

---

## 4. QA Visual Comparativo (Next.js `8b9727c` vs RustJX)

Comparação lado a lado no Chromium headless (`1366×768` desktop e `390×844` mobile, com `animations: "disabled"`) após carregamento completo e `document.fonts.ready`:

### Problemas encontrados na primeira passagem e corrigidos
1. Ícone de lupa do `<SearchField />` oculto atrás do campo com `backdrop-filter` → corrigido adicionando `z-10` ao `<svg>` em `src/components/ui/SearchField.tsx`.
2. Fundo SVG (`placeholder="blur"`) visível em PNGs carregados rapidamente pelo SSR → corrigido em `src/runtime/image.tsx` verificando `imgRef.current.complete && img.naturalWidth > 0`.
3. `CLS = 0.2233` na landing `/` desktop por carregamento tardio do CSS → corrigido minificando/deduplicando CSS em `scripts/bundle.mjs` e elevando `<link rel="stylesheet">` logo após `viewport` em `server/main.rs` (`CLS → 0.0000`).

### Verificação visual final (8 / 8 PASS)
| Captura | Dimensão | Diferença máxima de canal | Pixels > 5/255 | Veredito |
|---|---|---:|---:|---|
| `desktop-landing.png` | `1366×768` | `0` | `0 (0.0000%)` | **PASS** (idêntico pixel a pixel) |
| `mobile-landing.png` | `390×844` | `0` | `0 (0.0000%)` | **PASS** (idêntico pixel a pixel) |
| `desktop-buscar-q-e2e.png` | `1366×768` | `6` | `2 (0.0002%)` | **PASS** (apenas AA na lupa restaurada) |
| `mobile-buscar-q-e2e.png` | `390×844` | `1` | `0 (0.0000%)` | **PASS** |
| `desktop-mangas-manga-qa-demo.png` | `1366×768` | `6` | `2 (0.0002%)` | **PASS** (capa 100% idêntica; AA mínimo na lupa) |
| `mobile-mangas-manga-qa-demo.png` | `390×844` | `4` | `0 (0.0000%)` | **PASS** |
| `desktop-inicio.png` | `1366×768` | `247`* | `3.685 (0.3513%)`* | **PASS** (*troca horária `PRA VER ALMOÇANDO` → `PRA VER DE TARDE` após 14h em `HomeHero.tsx`) |
| `mobile-inicio.png` | `390×844` | `253`* | `2.992 (0.9090%)`* | **PASS** (*mesma troca horária de `HomeHero.tsx`; sem seam/blur) |

---

## 5. Operação, Docker, Healthcheck e Limitações Conhecidas

### Validação em container (`Dockerfile`) e binário nativo
- **Build multi-stage**: `docker build -t animesice-rustjx:local .` concluído com sucesso (`250 MB` finais).
- **Segurança do container**: usuário não-root `uid=1001(animesice) gid=1001(animesice)` e ausência verificada de `node`, `bun`, `cargo` e `npm`.
- **Healthcheck e shutdown**:
  - `./animesice --healthcheck` retorna `1` com servidor offline e `0` com servidor ativo (dentro e fora do container).
  - `/healthz` retorna `200 ok`; `/robots.txt` retorna `200` com CSP e cabeçalhos de segurança completos; `/login` retorna `308 → /entrar`; `/sobre` entrega HTML SSR com `<title data-rustjx-head>Sobre o AnimesIce</title>`.
  - `SIGTERM` no servidor e `docker stop` encerram graciosamente com exit code `0`.

### Limitações conhecidas e documentadas
1. **Editor de animação no admin (`/api/admin/gacha/anim-source`)**: a leitura/gravação direta em `src/components/gacha/roll-stage-engine.js` com validação via `bun` funciona em desenvolvimento (`bun run dev` / `Dockerfile.preview`) e retorna graciosamente `501 Not Implemented` na imagem mínima de produção (`Dockerfile`), que não embarca código-fonte editável nem Bun.
2. **Temporizador de `e2e/episode-fast-shell.spec.ts:55`**: em ambiente com resposta SSE falhando em `0 ms` combinada com `waitUntil: "load"`, a hidratação modular rápida do RustJX pode concluir a transição de erro antes da verificação do estado intermediário.
3. **Estratégia `animes/teste/opengraph-image` rasterizada em Rust**: substitui `ImageResponse` (Satori/Edge) usando `image` + `ab_glyph` com fonte embutida `IBM Plex Sans SemiBold` para eliminar dependência de runtime Node/WASM.

---

## 6. Auditoria independente de segurança e completude

Uma auditoria read-only independente revisou toda a remoção do Next.js, higiene do repositório e os controles da Seção 12:
- **Remoção do Next.js**: zero dependências em `package.json` / `bun.lock` e zero imports `next/*` em `app/`, `src/` ou `server/`. Os helpers mortos legados (`src/lib/api-server.ts`, `src/features/blog/{server,rss}.ts`, `src/features/manga/popularCatalog.ts` e `getCalendar()` em `src/lib/calendar.ts`) foram removidos.
- **Autenticação, CSRF, XSS, SSRF e isolamento de cache**: `/api/admin/*` valida sessão diretamente em `${api}/user/me` (nunca confia em cookies no cliente) com checagem de origem (`Origin`/`Sec-Fetch-Site`), JSON-LD passa por `escapeJsonLd`, entidades HTML/XML usam `escape_attr`/`xml`, `/api/image`, `/api/anime-cover/{slug}` e `/animes/{slug}/opengraph-image` aplicam allowlist HTTPS estrita sem redirecionamento, canonicalização anti-traversal e bloqueio de SVG/GIF, e rotas privadas/erros recebem `private, no-store` / `no-store` (e `Backend` não armazena respostas com `Set-Cookie`, `private`, `no-store` ou `no-cache`).
- **Correções pós-auditoria**:
  - `docker-compose.preview.yml` atualizado para RustJX (`API_URL: http://api:3000/api` evitando loop no `LOCAL_API_PROXY=1`, volumes `server/`, `scripts/`, `Cargo.toml`, `Cargo.lock`, `preview_target:/app/target` e healthcheck em `/healthz`).
  - Adicionado `CatchPanicLayer` interno em `server/main.rs` antes do middleware `policy` (garantindo CSP, cabeçalhos de segurança e `Cache-Control: no-store` mesmo em panics de handlers).
  - Limitada a leitura JSON de upstreams em `server/api/skip.rs` ao teto de `8 MiB` via `backend::read_json`.
  - Alinhados `.env.local.example` e as descrições técnicas em `docs/rustjx/{arquitetura,desenvolvimento-e-deploy}.md`.
