# Hybrid Scraping & Layered E2E Architecture

## Overview

- **Blood Browser**: pinned to `v0.1.5` (`blood-browser-linux-x64.gz`, SHA-256 `5d3ba08d47319c514fd0c03e876e7c497ab8a7a3a1da11097b04530f11faa352`).
- **Queues (BullMQ/Redis)**: strictly `scrape-http` (concurrency `12`), `scrape-blood` (concurrency `6`), `scrape-chromium` (concurrency `1`). (BullMQ v6 disallows `:` in queue names.)
- **Watchtower**: existing PostgreSQL-backed queue is preserved untouched (no migration).
- **Incremental cache**: PostgreSQL `ScrapeUrlCache` stores `etag`, `lastModified`, `contentHash`, `entityStatus`, `lastCheckedAt`, and `expiresAt`. TTLs: `airing` = `45m`, `upcoming` = `24h`, `finished` = `14d`. On `304 Not Modified`, only `lastCheckedAt` and `expiresAt` are updated and parsing/writes are skipped.
- **Circuit breaker**: Redis-backed per domain with threshold `5`, cooldown `15m`, half-open single probe, and rate-limit jitter `±20%`.
- **WAF detection**: `detectWafOrBlock` separates `shouldEscalate` (layer escalation) from `shouldTripCircuit` (breaker failure accounting).

## Host-to-Layer Mapping

Default strategy for all hosts is **HTTP**. No host is added to `BLOOD_ALLOWED_HOSTS` or `CHROMIUM_PINNED_HOSTS` without explicit evidence from an adapter or fixture.

| Strategy | Policy Env | Current Hosts | Evidence |
| --- | --- | --- | --- |
| HTTP | default | `animesbrasil.me`, `animesdigital.org`, `animesonlinecc.to`, `animesonline.cloud`, `animesorion.cc`, `animexhd.xyz`, `animy.net`, `kairou.space`, `meusanimes.blog`, `neotoons.com.br`, `api.neotoons.com.br`, `topanimes.net` | Active source adapters in `src/embed/scrape/*.source.ts` (including `kairou.space` from PR #41 and `animesonline` aliases) |
| Blood Browser (CDP) | `BLOOD_ALLOWED_HOSTS` | *(intentionally empty)* | Host review completed: no active host showed reproducible WAF blocking requiring Blood (Cloudflare markers alone are insufficient). Keep empty until reviewed evidence justifies adding a host. |
| Chromium local (IP/Xvfb) | `CHROMIUM_PINNED_HOSTS` | `filemoon.sx`, `mixdrop.ag`, `mxdrop.click`, `embedwish.com` | Proven by `HEADFUL_ONLY_TOKEN_RE` in `src/embed/scrape/scrape.service.ts` (attestation/PoW/JS player requires Xvfb + `headless:false`) |

## CDP Egress Policy Limits

`src/embed/scrape/blood-egress-policy.ts` blocks non-HTTP(S) schemes, cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`), localhost (unless `BLOOD_ALLOW_LOCALHOST_FIXTURES=true` for local E2E), private IPv4/IPv6 ranges, and hosts outside `BLOOD_ALLOWED_HOSTS`.

A Docker bridge network alone is not a complete SSRF boundary for redirected subresources; pair this policy with container network egress rules in production.
