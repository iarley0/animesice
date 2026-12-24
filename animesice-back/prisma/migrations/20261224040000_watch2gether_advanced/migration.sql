-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('SCHEDULED', 'LIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "RoomQueueItemStatus" AS ENUM ('PENDING', 'PLAYING', 'WATCHED', 'SKIPPED');

-- AlterTable
ALTER TABLE "Room"
  ADD COLUMN "hostId" TEXT,
  ADD COLUMN "status" "RoomStatus" NOT NULL DEFAULT 'LIVE',
  ADD COLUMN "endedAt" TIMESTAMP(3),
  ADD COLUMN "controlLocked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "inviteVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "inviteExpiresAt" TIMESTAMP(3),
  ADD COLUMN "inviteRevokedAt" TIMESTAMP(3);

-- Backfill hostId and scheduled status
UPDATE "Room" SET "hostId" = "creatorId" WHERE "hostId" IS NULL;
UPDATE "Room" SET "status" = 'SCHEDULED' WHERE "scheduledAt" IS NOT NULL AND "scheduledAt" > NOW();

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Room_hostId_idx" ON "Room"("hostId");

-- CreateIndex
CREATE INDEX "Room_status_scheduledAt_idx" ON "Room"("status", "scheduledAt");

-- CreateTable
CREATE TABLE "RoomQueueItem" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "animeSlug" TEXT NOT NULL,
  "episodeNumber" INTEGER NOT NULL,
  "position" INTEGER NOT NULL,
  "status" "RoomQueueItemStatus" NOT NULL DEFAULT 'PENDING',
  "addedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "RoomQueueItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RoomQueueItem_roomId_position_key" ON "RoomQueueItem"("roomId", "position");

-- CreateIndex
CREATE INDEX "RoomQueueItem_roomId_status_position_idx" ON "RoomQueueItem"("roomId", "status", "position");

-- AddForeignKey
ALTER TABLE "RoomQueueItem" ADD CONSTRAINT "RoomQueueItem_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomQueueItem" ADD CONSTRAINT "RoomQueueItem_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "RoomVisit"
  ADD COLUMN "episodeNumber" INTEGER,
  ADD COLUMN "progressSec" INTEGER NOT NULL DEFAULT 0;
