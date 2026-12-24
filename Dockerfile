# syntax=docker/dockerfile:1

# --- Stage 1: Frontend (Bun + rustjx) ---
FROM oven/bun:1.4.5 AS web-deps
WORKDIR /app/animesice
COPY animesice/package.json animesice/bun.lock ./
RUN bun install --frozen-lockfile

FROM rust:1.88-bookworm AS web-builder
WORKDIR /app
COPY --from=web-deps /app/animesice/node_modules ./animesice/node_modules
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
WORKDIR /app/animesice-back
COPY animesice-back/package.json animesice-back/package-lock.json animesice-back/.npmrc ./
COPY animesice-back/vendor/catalog-search-rs/packages/napi ./vendor/catalog-search-rs/packages/napi
RUN npm ci --ignore-scripts
COPY animesice-back ./
COPY src/shared /app/src/shared
RUN npx prisma generate && npm run build

# --- Stage 3: Scraper & Reconciler Rust binaries ---
FROM rust:1.88-bookworm AS scraper-builder
WORKDIR /app/animesice-back/scraper-rust
COPY animesice-back/scraper-rust ./
RUN cargo build --release --locked --bin watchtower-worker --bin anime-reconciler

# --- Stage 4: Runtime ---
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=server-builder /app/animesice-back/dist ./server/dist
COPY --from=server-builder /app/animesice-back/node_modules ./server/node_modules
COPY --from=server-builder /app/animesice-back/prisma ./server/prisma
COPY --from=server-builder /app/animesice-back/package.json ./server/package.json
COPY --from=web-builder /app/target/release/animesice ./bin/animesice
COPY --from=web-builder /app/animesice/dist ./web/dist
COPY --from=web-builder /app/animesice/public ./web/public
COPY --from=scraper-builder /app/animesice-back/scraper-rust/target/release/watchtower-worker ./bin/watchtower-worker
COPY --from=scraper-builder /app/animesice-back/scraper-rust/target/release/anime-reconciler ./bin/anime-reconciler
EXPOSE 3000 3001
CMD ["node", "server/dist/animesice-back/src/main.js"]
