# Desenvolvimento, Deploy e Rollback

## Pré-requisitos locais

Para compilar, testar e executar o projeto em ambiente limpo:

- **Rust** (`rustup`): toolchain `stable` com suporte à edition 2024 (`>= 1.85`; validado com `rustc 1.100.1`).
- **Bun**: `1.4.5`
- **Node.js**: `22.x` (validado com `v22` / `v24`)
- Para rodar testes E2E: navegadores Playwright (`bun x playwright install chromium`).

---

## Instalação limpa e desenvolvimento local

```bash
git clone https://github.com/1arley/animesice.git
cd animesice
bun install
bun run dev
```

O script `bun run dev` (`scripts/dev.mjs`) executa `predev`, roda `scripts/bundle.mjs`, compila `target/debug/animesice` via `cargo build --locked`, sobe o servidor local (`127.0.0.1:3000` por padrão, aceitando `--hostname` e `--port`) e monitora `app/`, `src/` e `server/` para recompilar o bundle e o executável automaticamente.

Para apontar o desenvolvimento para um backend específico (ou mock local `node e2e/mock-backend.js`):

```bash
PUBLIC_API_URL=http://localhost:3001/api INCLUDE_LOCAL_API=1 bun run dev
```

---

## Build de produção

```bash
bun install --frozen-lockfile
PUBLIC_API_URL=https://api.animesice.app/api \
PUBLIC_SITE_URL=https://animesice.app \
INCLUDE_LOCAL_API=0 \
bun run build

bun run check:chunk-recovery
bun run start
```

Artefatos necessários em produção:
- `./target/release/animesice` (binário nativo com `dist/server.js`, `dist/style.css`, `dist/head.html`, `dist/routes.rs`, `dist/public.json`, `dist/chunks-manifest.json`, `dist/legacy-blog.json` e fonte OG embutidos).
- `./dist/chunks/` (chunks ESM divididos por rota, servidos em `/chunks/*`).
- `./public/` (imagens, ícones, fontes `.woff2` e assets estáticos).

> **Observação:** Diferente do runtime anterior, **não é necessário** instalar `node_modules`, Node.js, Bun ou Cargo no servidor de produção. O binário linka apenas com glibc padrão do Linux (`debian:bookworm-slim`).

---

## Variáveis de ambiente

### Build-time e fallback embutido (`scripts/bundle.mjs` / `dist/public.json`)
| Variável | Fallback legado aceito | Padrão | Uso |
|---|---|---|---|
| `PUBLIC_SITE_URL` | `NEXT_PUBLIC_SITE_URL` | `https://animesice.app` | Origem canônica do site (SEO, feeds, CSRF) |
| `PUBLIC_API_URL` | `NEXT_PUBLIC_API_URL` | `https://api.animesice.app/api` | URL base da API do backend |
| `PUBLIC_ASSET_URL` | `NEXT_PUBLIC_ASSET_URL` | `https://animesice.vercel.app` | Host de assets legado (redirecionado para o site em rotas HTML) |
| `PUBLIC_ADSENSE_CLIENT` | `NEXT_PUBLIC_ADSENSE_CLIENT` | `ca-pub-2885915887212760` | Meta `google-adsense-account` |
| `PUBLIC_ADSENSE_SLOT` | `NEXT_PUBLIC_ADSENSE_SLOT` | `""` | Slot de anúncios |
| `PUBLIC_TURNSTILE_SITEKEY` | `NEXT_PUBLIC_TURNSTILE_SITEKEY` | `0x4AAAAAAEJ2yW0QjDiK6Rmj` | Sitekey do Turnstile |
| `INCLUDE_LOCAL_API` | — | `0` | Quando `1`, inclui `http://localhost:<port>` e `http://127.0.0.1:<port>` na CSP |
| `EPISODE_FAST_SHELL_ENABLED` | — | `false` | Habilita modo shell rápido na página de episódio somente quando `"true"` |

### Runtime (`server/main.rs`)
| Variável | Padrão | Uso |
|---|---|---|
| `BIND_ADDR` / `HOST` | `127.0.0.1` (Docker: `0.0.0.0`) | Endereço IP de escuta |
| `PORT` | `3000` | Porta HTTP e alvo do flag `--healthcheck` |
| `RUSTJX_ADDR` | — | Sobrescreve `host:port` completo caso definido |
| `API_URL` / `PUBLIC_API_URL` | Valor embutido em `public.json` | Sobrescreve a API consultada pelo servidor em runtime |
| `PUBLIC_SITE_URL` / `RUSTJX_PUBLIC_URL` | Valor embutido em `public.json` | Sobrescreve a origem canônica em runtime |
| `LOCAL_API_PROXY` | `0` | Quando `1`, ativa proxy reverso `/api/{*path}` para `API_URL` (preview local) |
| `MOCK_BACKEND_PORT` | `3001` | Porta local liberada na CSP quando `INCLUDE_LOCAL_API=1` |
| `RUST_LOG` | `info` | Nível dos logs JSON estruturados enviados para stdout |

> `server/api/skip.rs` consulta os endpoints HTTPS fixos `https://graphql.anilist.co` e `https://api.aniskip.com`.

---

## Containerização (Docker) e Healthcheck

O `Dockerfile` adota build multi-stage em quatro estágios (`deps` → `assets` → `builder` → `runner`):
- A imagem final (`runner`) usa `debian:bookworm-slim` com `ca-certificates`, roda com usuário sem privilégios `animesice` (`uid/gid 1001`) e **não contém** `node`, `bun`, `cargo` ou `node_modules`.
- O `HEALTHCHECK` nativo executa `["./animesice", "--healthcheck"]`, que verifica `GET http://127.0.0.1:${PORT:-3000}/healthz` retornando HTTP `200` com corpo `"ok"`.
- O servidor trata `SIGINT` e `SIGTERM` drenando conexões ativas por até `30s`.

```bash
docker build -t animesice-frontend:rustjx .
docker run -d --name animesice-web -p 3000:3000 animesice-frontend:rustjx
```

Para container de desenvolvimento/preview com watch e recompilação automática:
```bash
docker build -f Dockerfile.preview -t animesice-preview .
docker run --rm -p 3000:3000 animesice-preview
```

---

## CI/CD

- **`.github/workflows/ci.yml`**: instala Node 22, Bun `1.4.5` e Rust `stable` (com cache de Bun e Cargo via `Swatinem/rust-cache@v2`), executa `typecheck`, `lint`, `test:donations`, `test:vip`, `check:skip-times`, `test:server`, `test:runtime`, `build` (produção com `PUBLIC_API_URL=https://api.animesice.app/api`) e `check:chunk-recovery`.
- **`.github/workflows/docker-build.yml`**: constrói e publica a imagem Docker multi-stage passando `PUBLIC_API_URL`, `PUBLIC_SITE_URL` e `PUBLIC_ADSENSE_SLOT` (com fallback para o secret legado `NEXT_PUBLIC_ADSENSE_SLOT`).

---

## Estratégia de Rollback

A migração **não altera nenhum contrato HTTP do backend (`animesice-back`) nem o esquema do banco de dados**. Portanto, o rollback é imediato e restrito à camada de frontend:

1. **Rollback em container / orquestrador (tempo estimado < 1 min)**:
   - Reverter a tag da imagem em produção para o digest/tag anterior do Next.js (anterior ao merge desta PR) ou promover a tag de backup gerada antes do deploy e reiniciar o serviço apontando para a mesma `API_URL`.
2. **Rollback por Git / re-deploy a partir da baseline (`8b9727c`)**:
   - Criar um `git revert -m 1 <merge-commit>` na branch `main` (ou rebuildar a imagem Docker a partir da tag/commit `8b9727c`) e acionar o workflow `docker-build.yml`.
3. **Invalidação no navegador / CDN**:
   - Os arquivos do RustJX usam `/chunks/*` e `/assets/rustjx-v1-*` (distintos de `/_next/static/*`), com `chunks` imutáveis por hash. Ao reverter a versão HTML, clientes em cache recarregam os chunks correspondentes ou acionam o fallback de navegação de documento ao detectar divergência de `buildId`.
