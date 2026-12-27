-- CreateEnum
CREATE TYPE "AffiliateProvider" AS ENUM ('AMAZON', 'SHOPEE', 'MERCADO_LIVRE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AffiliatePlacement" AS ENUM ('ANIME_DETAIL', 'MANGA_READER', 'GLOBAL');

-- CreateTable
CREATE TABLE "AffiliateOffer" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "url" TEXT NOT NULL,
    "imageUrl" TEXT,
    "provider" "AffiliateProvider" NOT NULL DEFAULT 'AMAZON',
    "placement" "AffiliatePlacement" NOT NULL DEFAULT 'ANIME_DETAIL',
    "animeId" TEXT,
    "ctaLabel" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AffiliateOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AffiliateOffer_active_placement_animeId_idx" ON "AffiliateOffer"("active", "placement", "animeId");

-- CreateIndex
CREATE INDEX "AffiliateOffer_priority_createdAt_idx" ON "AffiliateOffer"("priority" DESC, "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AffiliateOffer_provider_idx" ON "AffiliateOffer"("provider");

-- AddForeignKey
ALTER TABLE "AffiliateOffer" ADD CONSTRAINT "AffiliateOffer_animeId_fkey" FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE SET NULL ON UPDATE CASCADE;
