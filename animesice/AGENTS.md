# Repository Guidelines

## Role and First Checks

Act as repository leader. Read relevant `SKILL.md` before work; required for UI work: `frontend-design`, `web-design-guidelines`, and `accessibility`. Use `grilling` for `$grill-me` requests.

Inspect `git status`, existing diffs, route structure, and installed dependencies before editing. Preserve user changes. Prefer smallest working diff; reuse or delete before adding abstractions.

## Project Structure

- `app/`: React page views, layouts, route groups, and admin screens compiled into the RustJX route manifest.
- `server/`: Rust + Axum + RustJX server (`main.rs`, `backend.rs`, `pages.rs`, `api/`, `images.rs`, `seo/`).
- `src/runtime/`: RustJX runtime adapters (`link.tsx`, `image.tsx`, `navigation.tsx`, `dynamic.tsx`, `head.tsx`, `page.ts`, `error-boundary.tsx`, `ssr-polyfills.ts`).
- `src/components/`, `src/features/`: reusable React UI, including `gacha/` card and preview components.
- `src/lib/`, `src/types/`: API client, auth, utilities, and contracts.
- `e2e/`: Playwright journeys; `scripts/`: bundler (`bundle.mjs`), dev watcher (`dev.mjs`), checks, and benchmarks.
- `tools/`: standalone programmatic 2D art & cosmetic authoring framework (`tools/README.md`, `tools/docs/AGENT-AUTHORING-GUIDE.md`) with isolated `tools/package.json` (`paper-jsdom`, `@svgdotjs/svg.js`, `gsap`, `svgo`, WebGL2 shaders); excluded from runtime/ESLint/Docker builds and invoked via `bun run cosmetics:*` or inside `tools/`.
- `remotion/`: standalone programmatic video & motion production framework (`remotion/README.md`, `remotion/docs/AGENT-AUTHORING-GUIDE.md`) with isolated `remotion/package.json` (`remotion`, `@remotion/bundler`, `@remotion/renderer`, `@remotion/transitions`, `@remotion/shapes`, `zod`); excluded from runtime/ESLint/Docker builds and invoked via `bun run video:*`, `bun run render:gacha`, or inside `remotion/`.
- `../animesice-back/`: NestJS + Prisma API; migrations in `prisma/migrations/`.

## Commands

Frontend: `bun run dev`, `bun run typecheck`, `bun run lint`, `bun run test:server`, `bun run test:runtime`, `bun run build`, `bun run start`, `bun run test:e2e`.

Backend: `npm run build`, `npx prisma generate`, `npx prisma validate`, and targeted Jest commands from backend `package.json`. Never apply migrations to remote databases automatically.

## UI, Security, Technology

Use installed React 19, RustJX, Tailwind CSS 4, Motion/GSAP, Lenis, and OGL. Do not add packages when native CSS/DOM or installed dependency solves task. Inspect `https://animate-ui.com/` and `https://magicui.design/` for patterns; adapt to AnimeSice language, never copy blindly.

Use semantic HTML, visible focus, keyboard operation, labels, `aria-live`, targets >=44px, reduced-motion support, responsive layouts, and safe contrast. Keep controls outside artwork when interaction could obscure it. Sanitize untrusted SVG/HTML at backend boundaries. Keep client navigation/link/image imports on `@/runtime/*`.

For animation work, read `.agents/skills/animesice-motion-design/SKILL.md`; derive motion from the host component and inspect it composited at its real size before handoff.

## Code, Tests, Delivery

TypeScript strictness stays enabled (`cargo check` / `cargo test --locked` for Rust changes). Components PascalCase; hooks `useX`; route folders lowercase Portuguese. Keep API/query contracts stable; add `308` redirects for renamed routes (`REDIRECTS` in `server/main.rs`). Add one focused test/assertion for non-trivial logic. Run `typecheck`, `lint`, `test:server`, `test:runtime`, `build`, `check:chunk-recovery`, and `git diff --check` before handoff.

Use Conventional Commit subjects, e.g. `feat(gacha): add card back editor`. PRs describe behavior, migrations, route/API changes, test commands, accessibility impact, screenshots for UI, env vars, rollback steps, and known gaps.
