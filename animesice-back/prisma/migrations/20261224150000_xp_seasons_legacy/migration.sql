-- CreateEnum
CREATE TYPE "SeasonStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateTable
CREATE TABLE "Season" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "theme" TEXT,
    "status" "SeasonStatus" NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "endsAt" TIMESTAMPTZ(6) NOT NULL,
    "closedAt" TIMESTAMPTZ(6),
    "closedById" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Season_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSeasonProgress" (
    "seasonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 1,
    "tier" TEXT NOT NULL DEFAULT 'Cristal',
    "rankPosition" INTEGER,
    "actionsCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSeasonProgress_pkey" PRIMARY KEY ("seasonId","userId")
);

-- CreateTable
CREATE TABLE "XpLedger" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "points" INTEGER NOT NULL CHECK ("points" > 0),
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XpLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserLegacyBadge" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "badgeCode" TEXT NOT NULL,
    "badgeName" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "rankPosition" INTEGER,
    "xpEarned" INTEGER NOT NULL,
    "cosmeticStyle" TEXT,
    "cosmeticFrame" TEXT,
    "awardedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserLegacyBadge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Season_code_key" ON "Season"("code");
CREATE INDEX "Season_status_startsAt_idx" ON "Season"("status", "startsAt");

-- CreateIndex
CREATE INDEX "UserSeasonProgress_seasonId_xp_userId_idx" ON "UserSeasonProgress"("seasonId", "xp", "userId");
CREATE INDEX "UserSeasonProgress_userId_updatedAt_idx" ON "UserSeasonProgress"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "XpLedger_userId_action_source_key" ON "XpLedger"("userId", "action", "source");
CREATE INDEX "XpLedger_seasonId_userId_createdAt_idx" ON "XpLedger"("seasonId", "userId", "createdAt");
CREATE INDEX "XpLedger_userId_category_createdAt_idx" ON "XpLedger"("userId", "category", "createdAt");
CREATE INDEX "XpLedger_userId_action_createdAt_idx" ON "XpLedger"("userId", "action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserLegacyBadge_seasonId_userId_badgeCode_key" ON "UserLegacyBadge"("seasonId", "userId", "badgeCode");
CREATE INDEX "UserLegacyBadge_userId_awardedAt_idx" ON "UserLegacyBadge"("userId", "awardedAt");
CREATE INDEX "UserLegacyBadge_seasonId_tier_idx" ON "UserLegacyBadge"("seasonId", "tier");

-- AddForeignKey
ALTER TABLE "UserSeasonProgress" ADD CONSTRAINT "UserSeasonProgress_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserSeasonProgress" ADD CONSTRAINT "UserSeasonProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpLedger" ADD CONSTRAINT "XpLedger_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "XpLedger" ADD CONSTRAINT "XpLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserLegacyBadge" ADD CONSTRAINT "UserLegacyBadge_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserLegacyBadge" ADD CONSTRAINT "UserLegacyBadge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce XpLedger immutability at DB level (permit ON DELETE CASCADE when parent User is deleted)
CREATE OR REPLACE FUNCTION prevent_xp_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "User" WHERE id = OLD."userId") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'XpLedger is immutable: % is not allowed', TG_OP;
END $$;

CREATE TRIGGER xp_ledger_immutable
BEFORE UPDATE OR DELETE ON "XpLedger"
FOR EACH ROW EXECUTE FUNCTION prevent_xp_ledger_mutation();

-- Seed initial active season for current UTC quarter if none exists
INSERT INTO "Season" ("id", "code", "name", "theme", "status", "startsAt", "endsAt", "updatedAt")
SELECT
    'season_' || to_char(now() AT TIME ZONE 'UTC', 'YYYY') || '_t' || to_char(now() AT TIME ZONE 'UTC', 'Q'),
    to_char(now() AT TIME ZONE 'UTC', 'YYYY') || '-T' || to_char(now() AT TIME ZONE 'UTC', 'Q'),
    'Temporada ' || to_char(now() AT TIME ZONE 'UTC', 'YYYY') || ' T' || to_char(now() AT TIME ZONE 'UTC', 'Q'),
    'Aurora',
    'ACTIVE'::"SeasonStatus",
    date_trunc('quarter', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',
    (date_trunc('quarter', now() AT TIME ZONE 'UTC') + interval '3 months') AT TIME ZONE 'UTC',
    now()
WHERE NOT EXISTS (SELECT 1 FROM "Season" WHERE "status" = 'ACTIVE');
