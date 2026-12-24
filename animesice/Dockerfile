# syntax=docker/dockerfile:1

############################
# deps — instala dependências JavaScript com lockfile
############################
FROM node:22-slim AS deps
COPY --from=oven/bun:1.4.5-slim /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
COPY animesice/package.json ./animesice/package.json
COPY animesice-back/package.json ./animesice-back/package.json
COPY animesice-back/vendor/catalog-search-rs/packages/napi ./animesice-back/vendor/catalog-search-rs/packages/napi
COPY animesice-back/scripts/semantic-release-npm ./animesice-back/scripts/semantic-release-npm
RUN bun install --frozen-lockfile

############################
# assets — gera dist/server.js, dist/style.css, dist/head.html, routes.rs e chunks/ ESM
############################
FROM node:22-slim AS assets
COPY --from=oven/bun:1.4.5-slim /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/animesice/node_modules ./animesice/node_modules
COPY animesice ./animesice
COPY src/shared ./src/shared

# Variáveis públicas injetadas no bundle (aceita PUBLIC_* e fallback legado NEXT_PUBLIC_*).
ARG PUBLIC_API_URL
ARG NEXT_PUBLIC_API_URL
ENV PUBLIC_API_URL=${PUBLIC_API_URL:-${NEXT_PUBLIC_API_URL:-https://api.animesice.app/api}}
ARG PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SITE_URL
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL:-${NEXT_PUBLIC_SITE_URL:-https://animesice.app}}
ARG PUBLIC_ASSET_URL
ARG NEXT_PUBLIC_ASSET_URL
ENV PUBLIC_ASSET_URL=${PUBLIC_ASSET_URL:-${NEXT_PUBLIC_ASSET_URL:-https://animesice.vercel.app}}
ARG PUBLIC_TURNSTILE_SITEKEY
ARG NEXT_PUBLIC_TURNSTILE_SITEKEY
ENV PUBLIC_TURNSTILE_SITEKEY=${PUBLIC_TURNSTILE_SITEKEY:-${NEXT_PUBLIC_TURNSTILE_SITEKEY:-0x4AAAAAAEJ2yW0QjDiK6Rmj}}
ARG PUBLIC_ADSENSE_CLIENT
ARG NEXT_PUBLIC_ADSENSE_CLIENT
ENV PUBLIC_ADSENSE_CLIENT=${PUBLIC_ADSENSE_CLIENT:-${NEXT_PUBLIC_ADSENSE_CLIENT:-ca-pub-2885915887212760}}
ARG PUBLIC_ADSENSE_SLOT
ARG NEXT_PUBLIC_ADSENSE_SLOT
ENV PUBLIC_ADSENSE_SLOT=${PUBLIC_ADSENSE_SLOT:-${NEXT_PUBLIC_ADSENSE_SLOT:-}}
ARG INCLUDE_LOCAL_API
ENV INCLUDE_LOCAL_API=${INCLUDE_LOCAL_API:-0}
ARG EPISODE_FAST_SHELL_ENABLED
ENV EPISODE_FAST_SHELL_ENABLED=${EPISODE_FAST_SHELL_ENABLED:-false}

RUN cd animesice && bun run typecheck && bun run bundle && bun run check:chunk-recovery

############################
# builder — compila o binário nativo RustJX
############################
FROM rust:1-bookworm AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY animesice/Cargo.toml ./animesice/Cargo.toml
COPY animesice/server ./animesice/server
COPY animesice-back/scraper-rust ./animesice-back/scraper-rust
COPY --from=assets /app/animesice/dist ./animesice/dist
RUN cargo build --release --locked -p animesice

############################
# runner — runtime mínimo sem Node.js, Bun ou Cargo
############################
FROM debian:bookworm-slim AS runner
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 animesice \
    && useradd --system --uid 1001 --gid 1001 --home-dir /app --no-create-home animesice

ENV BIND_ADDR=0.0.0.0
ENV PORT=3000
ENV RUST_LOG=info

COPY --from=builder --chown=animesice:animesice /app/target/release/animesice ./animesice
COPY --from=assets --chown=animesice:animesice /app/animesice/dist/chunks ./dist/chunks
COPY --from=assets --chown=animesice:animesice /app/animesice/public ./public

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["./animesice", "--healthcheck"]

USER animesice
EXPOSE 3000

CMD ["./animesice"]
