-- CreateEnum
CREATE TYPE "VipOrderStatus" AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'CANCELLED', 'REVERSED');

-- CreateEnum
CREATE TYPE "DiscordRoleSyncStatus" AS ENUM ('UNLINKED', 'IDLE', 'PENDING', 'SYNCED', 'NOT_IN_GUILD', 'FAILED');

-- AlterTable
ALTER TABLE "User"
  ADD COLUMN "vipTier" TEXT,
  ADD COLUMN "vipExpiresAt" TIMESTAMPTZ(6),
  ADD COLUMN "vipAccumulatedDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "vipExpiryNotifiedFor" TIMESTAMPTZ(6),
  ADD COLUMN "discordUserId" TEXT,
  ADD COLUMN "discordUsername" TEXT,
  ADD COLUMN "discordAvatar" TEXT,
  ADD COLUMN "discordLinkedAt" TIMESTAMPTZ(6),
  ADD COLUMN "discordRoleSyncStatus" "DiscordRoleSyncStatus" NOT NULL DEFAULT 'UNLINKED',
  ADD COLUMN "discordRoleSyncedAt" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "VipPlan" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "badgeLabel" TEXT NOT NULL DEFAULT 'VIP',
  "tier" TEXT NOT NULL DEFAULT 'BASIC',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sort" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "VipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VipPackage" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "durationDays" INTEGER NOT NULL,
  "priceCents" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT false,
  "sort" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "VipPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VipOrder" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "packageId" TEXT NOT NULL,
  "planSlug" TEXT NOT NULL,
  "tier" TEXT NOT NULL,
  "durationDays" INTEGER NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "status" "VipOrderStatus" NOT NULL DEFAULT 'PENDING',
  "provider" TEXT NOT NULL DEFAULT 'livepix',
  "reference" TEXT,
  "checkoutUrl" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ(6),
  "confirmedAt" TIMESTAMPTZ(6),
  "reversedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "VipOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_discordUserId_key" ON "User"("discordUserId");

-- CreateIndex
CREATE UNIQUE INDEX "VipPlan_slug_key" ON "VipPlan"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "VipPackage_code_key" ON "VipPackage"("code");

-- CreateIndex
CREATE INDEX "VipPackage_planId_active_sort_idx" ON "VipPackage"("planId", "active", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "VipOrder_reference_key" ON "VipOrder"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "VipOrder_userId_idempotencyKey_key" ON "VipOrder"("userId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "VipOrder_userId_createdAt_idx" ON "VipOrder"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "VipOrder_status_createdAt_idx" ON "VipOrder"("status", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "VipPackage" ADD CONSTRAINT "VipPackage_planId_fkey" FOREIGN KEY ("planId") REFERENCES "VipPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VipOrder" ADD CONSTRAINT "VipOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VipOrder" ADD CONSTRAINT "VipOrder_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "VipPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
