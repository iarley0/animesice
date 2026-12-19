# AGENTS.md — animesice-stack (root)

This is a **meta-repo**: a workspace holding three independently versioned
sub-projects, each with its own `package.json`, `AGENTS.md`, CI workflow, and
release flow. There is no root build, no root lockfile, no root `node_modules`,
and no root `package.json`. Run every command from inside the sub-project.

## Sub-projects

| Path | What | Verified stack | AGENTS.md |
|------|------|----------------|-----------|
| `animesice/` | Frontend (Next.js App Router) | Next 16.4, React 19, Tailwind 4, GSAP/Motion, Lenis, OGL, three.js, pixi.js, hls.js | `animesice/AGENTS.md` |
| `animesice-back/` | NestJS + Prisma API | NestJS 11, Prisma 7, PostgreSQL 15, Docker multi-stage | `animesice-back/AGENTS.md` |
| `animesice-gacha-roll-animation/` | Gacha front-end (Next.js) — newest, in active development | Next 16.4, Tailwind 4, hls.js, GSAP, Remotion. **No `animejs`, no `pixi.js`, no `three.js`.** | `animesice-gacha-roll-animation/AGENTS.md` |

## How to work here

- Read the sub-project's `AGENTS.md` first — it carries the exact commands,
  lint rules, commit conventions, and deploy flow.
- `animesice/` and `animesice-gacha-roll-animation/` share the same Next.js /
  React / Tailwind conventions and the same `../animesice-back/` sibling for
  the API. (The `animesice-gacha-roll-animation` repo is not part of this monorepo.)
- Cross-repo invariant: backend `GACHA_FOILS`
  (`animesice-back/src/gacha/gacha.constants.ts`) is mirrored in frontend
  `GachaCard.tsx`. `scripts/check-gacha-foils.mjs` (in both frontends) compares
  them and fails the build on divergence — a real past failure mode.
- Commits: Conventional Commits. Single branch: `main`.
- Deploy (monorepo): workflows live in `.github/workflows/` with path filters.
  Frontend release tags use `front-v*` (script `animesice/scripts/release.mjs`);
  backend uses semantic-release with `tagFormat: back-v${version}` (`animesice-back/.releaserc`).
  Docker Hub repos are split via secrets `DOCKERHUB_REPO_FRONT` / `DOCKERHUB_REPO_BACK`.
  Backend deploy is gated on a successful Release (backend) on `main` and uses the `production` environment.

## Repo-local tooling

- `.agents/skills/` — agent skills (`grill-with-docs`, `jev-capability-advisor`, `typesafe-ai`).
- `skills-lock.json` — pins installed skills with content hashes (in each sub-project).
- `animesice/tools/` — standalone programmatic 2D art & cosmetic toolkit (`animesice/tools/README.md`,
  `animesice/tools/docs/AGENT-AUTHORING-GUIDE.md`) integrated into the frontend repository
  with its own `package.json` (`paper-jsdom`, `@svgdotjs/svg.js`, `gsap`, `svgo`, WebGL2 shaders),
  strictly excluded from frontend runtime bundles (`npm run cosmetics:*` inside `animesice/`);
  also includes legacy `svg_embed.py` + `card-template.svg` (requires ImageMagick `magick` for `--width`/`--quality`).
- `animesice/remotion/` — standalone programmatic video & motion framework (`animesice/remotion/README.md`,
  `animesice/remotion/docs/AGENT-AUTHORING-GUIDE.md`) integrated into the frontend repository
  with its own `package.json` (`remotion`, `@remotion/bundler`, `@remotion/renderer`, `@remotion/transitions`,
  `@remotion/shapes`, `zod`), strictly excluded from frontend runtime bundles (`npm run video:*` and
  `npm run render:gacha` inside `animesice/`).
- `graphify-out/` — knowledge graph of the corpus (`graph.json`,
  `GRAPH_REPORT.md`) with dated snapshots. Query it with the graphify tools before answering
  architecture questions.
- `.grill/` — decision records (`.md` + `.jsonl` pairs) for major design choices.

## Non-obvious wiring

- Backend streaming uses signed URLs (token + IP + expiry), `STREAMING_TOKEN_TTL`,
  and a proxy at `/api/anime-cover/**`.
- Frontend `next.config.ts` bakes the CSP at build time. `INCLUDE_LOCAL_API=1`
  relaxes `connect-src`/`media-src` for `localhost:<MOCK_BACKEND_PORT>` (default
  3001). The e2e `webServer` in `playwright.config.ts` builds Next with that
  flag — do not run e2e without it.
- `LOCAL_API_PROXY=1` rewrites `/api/:path*` → `http://api:3000/api/:path*`
  (Docker compose).
- 308 redirects for renamed routes live in `next.config.ts`
  (`/pedidos` → `/comunidade/pedidos`, `/login` → `/entrar`,
  `/gacha/collection` → `/gacha/cartas`, etc.).

## Backend gotchas (from `animesice-back/AGENTS.md`)

- **VPS + Watchtower**: `.env` changes via `env_file` are not reloaded — must `docker compose recreate`. No `docker compose` on VPS (neither plugin nor v1). Production container runs `prisma migrate deploy || true`; a failed migration won't crash boot.
- **Video sources**: Our slug ≠ source slug (we carry audio/season). Sources resolve via URL template variants, then fall back to anime page listing (HTML uses single quotes `href='...'` — double-quote-only regex returns zero). Blogger player resolves via `resolvePlayerToken` (event-driven); fixed waits on `<video>` give false negatives. `playerflix.ink` returns 0 bytes without correct `Referer`.
- **Trusted media hosts**: `EMBED_ALLOWED_HOSTS` is static belt-and-braces; dynamic allowlist rebuilt from `Episode.videoUrl` at boot + hourly via `src/common/trusted-media-hosts.ts`. SSRF guard `isBlockedHostname` runs first.
- **Concurrency**: `MAX_CONCURRENT_SCRAPES` (=`TICK_CONCURRENCY`, prod=6) controls backfill rate. `claimBatch` uses `min(WT_TICK_BATCH, TICK_CONCURRENCY)` — raising only `WT_TICK_BATCH` does nothing. Higher concurrency needs `mem_limit` (Chromium contexts ~60-100 MB each).
- **Prisma**: Always `npx prisma generate` after schema changes. Never run migrations against production `DATABASE_URL` without verification. Use `npm run build` (NestJS compiler), not `tsc` directly.
- **ESLint**: `no-explicit-any` error in `src/`, off in `test/`. `no-floating-promises`, `no-unsafe-*`, `require-await` all error in `src/`.

## Verification order (backend)

1. `npm run lint`
2. `npx prettier --check "src/**/*.ts" "test/**/*.ts"`
3. `npx tsc --noEmit -p tsconfig.json`
4. Unit tests (`.env.test` via dotenv-cli)
5. E2E tests (real Postgres on port 5433, migrations applied)
6. `npm run build`

Run `npm run ci:local` (or `npm run ci:local -- --skip-docker`) before pushing — green here means green Actions.