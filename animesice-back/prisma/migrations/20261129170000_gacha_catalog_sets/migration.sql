CREATE TABLE "GachaCatalogSet" (
    "id" TEXT NOT NULL,
    "legacyKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GachaCatalogSet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GachaSetAnime" (
    "animeId" TEXT NOT NULL,
    "gachaSetId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'LEGACY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GachaSetAnime_pkey" PRIMARY KEY ("animeId")
);

CREATE TABLE "CardAnimeAppearance" (
    "cardId" TEXT NOT NULL,
    "animeId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MAL',
    "role" TEXT,
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CardAnimeAppearance_pkey" PRIMARY KEY ("cardId", "animeId")
);

CREATE TABLE "GachaAnimeRelationCandidate" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "sourceExternalId" INTEGER NOT NULL,
    "targetExternalId" INTEGER NOT NULL,
    "sourceAnimeId" TEXT,
    "targetAnimeId" TEXT,
    "relationType" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    CONSTRAINT "GachaAnimeRelationCandidate_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Card" ADD COLUMN "gachaSetId" TEXT;
ALTER TABLE "Card" ADD COLUMN "gachaSetAssignmentSource" TEXT NOT NULL DEFAULT 'LEGACY';
ALTER TABLE "GachaSetWishlist" ADD COLUMN "gachaSetId" TEXT;

CREATE UNIQUE INDEX "GachaCatalogSet_legacyKey_key" ON "GachaCatalogSet"("legacyKey");
CREATE INDEX "GachaCatalogSet_title_idx" ON "GachaCatalogSet"("title");
ALTER TABLE "GachaCatalogSet" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "GachaSetAnime" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX "GachaSetAnime_gachaSetId_idx" ON "GachaSetAnime"("gachaSetId");
CREATE INDEX "CardAnimeAppearance_animeId_idx" ON "CardAnimeAppearance"("animeId");
CREATE UNIQUE INDEX "GachaAnimeRelationCandidate_provider_sourceAnimeId_targetAnimeId_relationType_key"
    ON "GachaAnimeRelationCandidate"("provider", "sourceExternalId", "targetExternalId", "relationType");
CREATE INDEX "GachaAnimeRelationCandidate_state_provider_idx" ON "GachaAnimeRelationCandidate"("state", "provider");
CREATE INDEX "GachaAnimeRelationCandidate_sourceAnimeId_idx" ON "GachaAnimeRelationCandidate"("sourceAnimeId");
CREATE INDEX "GachaAnimeRelationCandidate_targetAnimeId_idx" ON "GachaAnimeRelationCandidate"("targetAnimeId");
CREATE INDEX "Card_gachaSetId_idx" ON "Card"("gachaSetId");
CREATE UNIQUE INDEX "GachaSetWishlist_userId_gachaSetId_key" ON "GachaSetWishlist"("userId", "gachaSetId");
CREATE INDEX "GachaSetWishlist_gachaSetId_idx" ON "GachaSetWishlist"("gachaSetId");

ALTER TABLE "GachaSetAnime" ADD CONSTRAINT "GachaSetAnime_animeId_fkey"
    FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GachaSetAnime" ADD CONSTRAINT "GachaSetAnime_gachaSetId_fkey"
    FOREIGN KEY ("gachaSetId") REFERENCES "GachaCatalogSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CardAnimeAppearance" ADD CONSTRAINT "CardAnimeAppearance_cardId_fkey"
    FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CardAnimeAppearance" ADD CONSTRAINT "CardAnimeAppearance_animeId_fkey"
    FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GachaAnimeRelationCandidate" ADD CONSTRAINT "GachaAnimeRelationCandidate_sourceAnimeId_fkey"
    FOREIGN KEY ("sourceAnimeId") REFERENCES "Anime"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GachaAnimeRelationCandidate" ADD CONSTRAINT "GachaAnimeRelationCandidate_targetAnimeId_fkey"
    FOREIGN KEY ("targetAnimeId") REFERENCES "Anime"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Card" ADD CONSTRAINT "Card_gachaSetId_fkey"
    FOREIGN KEY ("gachaSetId") REFERENCES "GachaCatalogSet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GachaSetWishlist" ADD CONSTRAINT "GachaSetWishlist_gachaSetId_fkey"
    FOREIGN KEY ("gachaSetId") REFERENCES "GachaCatalogSet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
