-- CreateEnum
CREATE TYPE "AffiliateProvider" AS ENUM ('AMAZON', 'SHOPEE');

-- CreateEnum
CREATE TYPE "AffiliatePlacement" AS ENUM ('CATALOG', 'MANGA_READER', 'BOTH');

-- CreateTable
CREATE TABLE "AffiliateOffer" (
    "id" TEXT NOT NULL,
    "animeId" TEXT,
    "provider" "AffiliateProvider" NOT NULL,
    "placement" "AffiliatePlacement" NOT NULL DEFAULT 'BOTH',
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "badge" TEXT,
    "imageUrl" TEXT NOT NULL,
    "affiliateUrl" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "clicks" INTEGER NOT NULL DEFAULT 0,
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
ALTER TABLE "AffiliateOffer" ADD CONSTRAINT "AffiliateOffer_animeId_fkey" FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;
