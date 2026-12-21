-- Additive and idempotent migration for reconcile-rs external metadata identities,
-- human review queue, and localized anime aliases (en / pt-BR).

DO $$
BEGIN
  CREATE TYPE "ExternalMetadataProvider" AS ENUM ('ANILIST', 'MAL', 'TMDB');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "ExternalIdentityRelation" AS ENUM ('EXACT', 'PART_OF');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "ReconciliationReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "AnimeAliasSource" AS ENUM ('ANILIST', 'MAL', 'TMDB', 'MANUAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "AnimeExternalId" (
  "id" TEXT NOT NULL,
  "animeId" TEXT NOT NULL,
  "provider" "ExternalMetadataProvider" NOT NULL,
  "externalId" TEXT NOT NULL,
  "relation" "ExternalIdentityRelation" NOT NULL DEFAULT 'EXACT',
  "season" INTEGER,
  "blockingKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "evidence" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AnimeExternalId_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AnimeExternalId_season_check" CHECK ("season" IS NULL OR "season" > 0)
);

DO $$
BEGIN
  ALTER TABLE "AnimeExternalId"
    ADD CONSTRAINT "AnimeExternalId_animeId_fkey"
    FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "AnimeExternalId_provider_externalId_key"
  ON "AnimeExternalId"("provider", "externalId");

CREATE INDEX IF NOT EXISTS "AnimeExternalId_animeId_idx"
  ON "AnimeExternalId"("animeId");

CREATE INDEX IF NOT EXISTS "AnimeExternalId_animeId_provider_idx"
  ON "AnimeExternalId"("animeId", "provider");

CREATE INDEX IF NOT EXISTS "AnimeExternalId_blockingKeys_idx"
  ON "AnimeExternalId" USING GIN ("blockingKeys");

CREATE TABLE IF NOT EXISTS "ReconciliationReview" (
  "id" TEXT NOT NULL,
  "animeId" TEXT NOT NULL,
  "provider" "ExternalMetadataProvider" NOT NULL,
  "status" "ReconciliationReviewStatus" NOT NULL DEFAULT 'PENDING',
  "selectedExternalId" TEXT,
  "selectedRelation" "ExternalIdentityRelation",
  "selectedSeason" INTEGER,
  "bestScore" DOUBLE PRECISION,
  "candidates" JSONB NOT NULL,
  "incomingSnapshot" JSONB NOT NULL,
  "reason" TEXT,
  "resolvedByUserId" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ReconciliationReview_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReconciliationReview_selectedSeason_check" CHECK ("selectedSeason" IS NULL OR "selectedSeason" > 0)
);

DO $$
BEGIN
  ALTER TABLE "ReconciliationReview"
    ADD CONSTRAINT "ReconciliationReview_animeId_fkey"
    FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "ReconciliationReview"
    ADD CONSTRAINT "ReconciliationReview_resolvedByUserId_fkey"
    FOREIGN KEY ("resolvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "ReconciliationReview_animeId_provider_key"
  ON "ReconciliationReview"("animeId", "provider")
  WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS "ReconciliationReview_status_createdAt_idx"
  ON "ReconciliationReview"("status", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "ReconciliationReview_animeId_provider_status_idx"
  ON "ReconciliationReview"("animeId", "provider", "status");

CREATE TABLE IF NOT EXISTS "AnimeAlias" (
  "id" TEXT NOT NULL,
  "animeId" TEXT NOT NULL,
  "locale" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "source" "AnimeAliasSource" NOT NULL DEFAULT 'MANUAL',
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AnimeAlias_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AnimeAlias_locale_check" CHECK ("locale" IN ('en', 'pt-BR'))
);

DO $$
BEGIN
  ALTER TABLE "AnimeAlias"
    ADD CONSTRAINT "AnimeAlias_animeId_fkey"
    FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "AnimeAlias_animeId_locale_title_key"
  ON "AnimeAlias"("animeId", "locale", "title");

CREATE INDEX IF NOT EXISTS "AnimeAlias_animeId_locale_idx"
  ON "AnimeAlias"("animeId", "locale");

CREATE INDEX IF NOT EXISTS "AnimeAlias_locale_title_idx"
  ON "AnimeAlias"("locale", "title");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS "AnimeAlias_title_trgm_idx" ON "AnimeAlias" USING GIN (LOWER("title") gin_trgm_ops)';
  END IF;
END $$;

-- Idempotent backfill of legacy Anime.anilistId and Anime.malId into AnimeExternalId.
INSERT INTO "AnimeExternalId" ("id", "animeId", "provider", "externalId", "relation", "blockingKeys", "evidence", "createdAt", "updatedAt")
SELECT
  gen_random_uuid()::text,
  a."id",
  'ANILIST'::"ExternalMetadataProvider",
  a."anilistId"::text,
  'EXACT'::"ExternalIdentityRelation",
  ARRAY[]::TEXT[],
  jsonb_build_object('migratedFrom', 'Anime.anilistId'),
  NOW(),
  NOW()
FROM "Anime" a
WHERE a."anilistId" IS NOT NULL
ON CONFLICT ("provider", "externalId") DO NOTHING;

INSERT INTO "AnimeExternalId" ("id", "animeId", "provider", "externalId", "relation", "blockingKeys", "evidence", "createdAt", "updatedAt")
SELECT
  gen_random_uuid()::text,
  a."id",
  'MAL'::"ExternalMetadataProvider",
  a."malId"::text,
  'EXACT'::"ExternalIdentityRelation",
  ARRAY[]::TEXT[],
  jsonb_build_object('migratedFrom', 'Anime.malId'),
  NOW(),
  NOW()
FROM "Anime" a
WHERE a."malId" IS NOT NULL
ON CONFLICT ("provider", "externalId") DO NOTHING;
