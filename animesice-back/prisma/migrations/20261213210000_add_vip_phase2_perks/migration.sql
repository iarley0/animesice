-- AlterTable
ALTER TABLE "User"
  ADD COLUMN "vipNameStyle" TEXT,
  ADD COLUMN "vipAvatarFrame" TEXT;

-- AlterTable
ALTER TABLE "ProfileBackground"
  ADD COLUMN "vipOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "AnimeRequest"
  ADD COLUMN "isVipPriority" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "AnimeRequestVote"
  ADD COLUMN "weight" INTEGER NOT NULL DEFAULT 1;
