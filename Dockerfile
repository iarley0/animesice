# syntax=docker/dockerfile:1

# --- Stage 1: Frontend (Bun + rustjx) ---
FROM oven/bun:1.4.5 AS web-deps
WORKDIR /app
COPY package.json bun.lock ./
COPY animesice/package.json ./animesice/package.json
COPY animesice-back/package.json ./animesice-back/package.json
COPY animesice-back/vendor/catalog-search-rs/packages/napi ./animesice-back/vendor/catalog-search-rs/packages/napi
COPY animesice-back/scripts/semantic-release-npm ./animesice-back/scripts/semantic-release-npm
RUN bun install --frozen-lockfile

FROM rust:1.88-bookworm AS web-builder
WORKDIR /app
COPY --from=web-deps /app/node_modules ./node_modules
COPY --from=web-deps /app/animesice/node_modules ./animesice/node_modules
COPY package.json bun.lock ./
COPY animesice-back/package.json ./animesice-back/package.json
COPY animesice ./animesice
COPY src/shared ./src/shared
COPY Cargo.toml Cargo.lock ./
COPY animesice-back/scraper-rust ./animesice-back/scraper-rust
RUN cd animesice && apt-get update && apt-get install -y --no-install-recommends curl unzip && \
    curl -fsSL https://bun.sh/install | bash && \
    export PATH="/root/.bun/bin:$PATH" && \
    bun run bundle && \
    cargo build --release --locked -p animesice

# --- Stage 2: Backend (NestJS + Prisma + Express) ---
FROM node:22-bookworm-slim AS server-builder
COPY --from=oven/bun:1.4.5 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=web-deps /app/node_modules ./node_modules
COPY --from=web-deps /app/animesice-back/node_modules ./animesice-back/node_modules
COPY package.json bun.lock ./
COPY animesice/package.json ./animesice/package.json
COPY animesice-back/package.json ./animesice-back/package.json
COPY animesice-back ./animesice-back
COPY src/shared ./src/shared
RUN cd animesice-back && bun run prisma:generate && bun run build

# --- Stage 3: Scraper & Reconciler Rust binaries ---
FROM rust:1.88-bookworm AS scraper-builder
WORKDIR /app/animesice-back/scraper-rust
COPY animesice-back/scraper-rust ./
RUN cargo build --release --locked --bin watchtower-worker --bin anime-reconciler

# --- Stage 4: Runtime ---
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
COPY --from=server-builder /app/node_modules ./node_modules
COPY --from=server-builder /app/animesice-back/node_modules ./animesice-back/node_modules
COPY --from=server-builder /app/animesice-back/dist ./animesice-back/dist
COPY --from=server-builder /app/animesice-back/prisma ./animesice-back/prisma
COPY --from=server-builder /app/animesice-back/prisma.config.ts ./animesice-back/prisma.config.ts
COPY --from=server-builder /app/animesice-back/package.json ./animesice-back/package.json
COPY --from=server-builder /app/animesice-back/vendor/catalog-search-rs/packages/napi ./animesice-back/vendor/catalog-search-rs/packages/napi
COPY --from=web-builder /app/target/release/animesice ./bin/animesice
COPY --from=web-builder /app/animesice/dist ./dist
COPY --from=web-builder /app/animesice/public ./public
COPY --from=scraper-builder /app/animesice-back/scraper-rust/target/release/watchtower-worker ./bin/watchtower-worker
COPY --from=scraper-builder /app/animesice-back/scraper-rust/target/release/anime-reconciler /usr/local/bin/anime-reconciler
EXPOSE 3000 3001
CMD ["node", "animesice-back/dist/animesice-back/src/main.js"]

FROM debian:bookworm-slim AS web-runtime
WORKDIR /app
ENV BIND_ADDR=0.0.0.0
ENV PORT=3000
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=web-builder /app/target/release/animesice ./animesice
COPY --from=web-builder /app/animesice/dist/chunks ./dist/chunks
COPY --from=web-builder /app/animesice/public ./public
EXPOSE 3000
CMD ["./animesice"]

FROM runtime AS api-runtime
