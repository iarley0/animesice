# AnimesIce — Frontend (RustJX + React 19 + TypeScript + Tailwind CSS 4)

Frontend do AnimesIce executado sobre **RustJX** (servidor HTTP nativo em Rust/Axum + workers V8 embutidos para SSR) com **React 19**, **TypeScript**, **Tailwind CSS 4** e empacotamento ESM com **esbuild**.

> Em produção, a aplicação roda a partir de um executável nativo (`./animesice`) com os chunks estáticos (`dist/chunks`) e arquivos públicos (`public`), sem depender de servidor Node.js, Bun ou Next.js em runtime.

## Sumário

- [Stack principal](#stack-principal)
- [Pré-requisitos](#pré-requisitos)
- [Desenvolvimento local](#desenvolvimento-local)
- [Build e execução em produção](#build-e-execução-em-produção)
- [Docker](#docker)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Documentação da migração para RustJX](#documentação-da-migração-para-rustjx)
- [Segurança e licença](#segurança-e-licença)

## Stack principal

- **Runtime HTTP & SSR**: Rust + Axum 0.8 + `rustjx` `0.3.0` + `v8` `158.0.0` (com ICU embutido)
- **Interface**: React 19 (`^19.0.0`), TypeScript (`^5.9.3`), Tailwind CSS 4 (`^4.3.3`)
- **Bundling & Tooling**: `esbuild` `0.27`, PostCSS, ESLint 9, Bun `1.4.5`, Cargo (Rust edition 2024)
- **Mídia, WebGL e Animações**: `hls.js`, `socket.io-client`, `gsap`, `motion`, `lenis`, `ogl`, `three`, `pixi.js`
- **Testes**: `cargo test` (unitários e integração HTTP/V8), `node --test`, Playwright

## Pré-requisitos

- **Rust** (`rustup` / toolchain `stable` com suporte à edition 2024, >= 1.85)
- **Bun** (`1.4.5`)
- **Node.js** (`22.x`)

## Desenvolvimento local

```bash
bun install
bun run dev
```

O comando `bun run dev` (`scripts/dev.mjs`) gera o bundle JavaScript/CSS (`scripts/bundle.mjs`), compila o binário Rust (`cargo build --locked`), sobe o servidor na porta `3000` (apontando por padrão para o backend em `http://localhost:3001/api`) e recompila automaticamente ao alterar arquivos em `app/`, `src/` ou `server/`.

## Build e execução em produção

```bash
bun run typecheck
bun run lint
bun run test:server
bun run test:runtime
bun run build
bun run check:chunk-recovery
bun run start
```

- `bun run bundle`: gera `dist/server.js`, `dist/client.js`, `dist/style.css`, `dist/head.html`, `dist/routes.rs`, `dist/public.json`, `dist/chunks-manifest.json` e `dist/chunks/*.js`.
- `bun run build`: executa `typecheck`, `bundle` e `cargo build --release --locked`, produzindo `./target/release/animesice`.
- `bun run start`: inicia `./target/release/animesice` (suporta `--healthcheck` para probes).

## Docker

```bash
docker build -t animesice-frontend .
docker run --rm -p 3000:3000 \
  -e PUBLIC_SITE_URL=https://animesice.app \
  -e PUBLIC_API_URL=https://api.animesice.app/api \
  animesice-frontend
```

A imagem final usa `debian:bookworm-slim` com usuário não-root (`animesice`), healthcheck nativo via `./animesice --healthcheck` e zero dependências JavaScript de runtime. Para ambiente de desenvolvimento em container, utilize `Dockerfile.preview`.

## Estrutura do projeto

- `server/`: servidor Rust/Axum (`main.rs`, `backend.rs`, `pages.rs`, `api/`, `images.rs`, `seo/`).
- `app/`: 102 rotas e 7 layouts do React preservando a hierarquia de URLs em português.
- `src/runtime/`: adaptadores de link, imagem, navegação client-side, carregamento dinâmico, head, tipos e error boundary.
- `src/components/`, `src/features/`, `src/lib/`, `src/types/`: componentes, features e clientes de API.
- `scripts/`: bundler ESM (`bundle.mjs`), servidor de desenvolvimento (`dev.mjs`), checks e benchmarks.
- `e2e/`: suíte Playwright, mock de backend e inicializador de testes.
- `tools/` e `remotion/`: frameworks isolados de autoria de cosméticos e vídeos (não entram no bundle de produção).

## Documentação da migração para RustJX

- [Arquitetura](docs/rustjx/arquitetura.md)
- [Matriz de compatibilidade](docs/rustjx/compatibilidade.md)
- [Desenvolvimento, deploy e rollback](docs/rustjx/desenvolvimento-e-deploy.md)
- [Benchmarks: Next.js vs RustJX](docs/rustjx/benchmarks.md)
- [Relatório de testes e QA](docs/rustjx/relatorio-testes.md)

## Segurança e licença

- Vulnerabilidades: consulte [SECURITY.md](SECURITY.md).
- Licença: consulte [LICENSE](LICENSE).
