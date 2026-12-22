-- Add non-null stable scopeKey to ReconciliationReview so season/source-scoped
-- PENDING reviews can coexist alongside legacy/global reviews.
ALTER TABLE "ReconciliationReview"
  ADD COLUMN IF NOT EXISTS "scopeKey" TEXT NOT NULL DEFAULT 'global';

-- Backfill any pre-existing NULL rows defensively (no-op when NOT NULL).
UPDATE "ReconciliationReview"
  SET "scopeKey" = 'global'
  WHERE "scopeKey" IS NULL OR btrim("scopeKey") = '';

-- Replace the previous partial unique index on (animeId, provider) with
-- (animeId, provider, scopeKey) for PENDING reviews.
DROP INDEX IF EXISTS "ReconciliationReview_animeId_provider_key";
CREATE UNIQUE INDEX IF NOT EXISTS "ReconciliationReview_animeId_provider_scopeKey_key"
  ON "ReconciliationReview" ("animeId", "provider", "scopeKey")
  WHERE (status = 'PENDING');
