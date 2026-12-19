-- CreateEnum
CREATE TYPE "CommunityListRole" AS ENUM ('EDITOR');

-- CreateTable
CREATE TABLE "CommunityList" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "views" INTEGER NOT NULL DEFAULT 0,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunityList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityListItem" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "animeId" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunityListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityListCollaborator" (
    "listId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CommunityListRole" NOT NULL DEFAULT 'EDITOR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityListCollaborator_pkey" PRIMARY KEY ("listId","userId")
);

-- CreateTable
CREATE TABLE "CommunityListLike" (
    "listId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityListLike_pkey" PRIMARY KEY ("listId","userId")
);

-- CreateTable
CREATE TABLE "CommunityListSave" (
    "listId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityListSave_pkey" PRIMARY KEY ("listId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "CommunityList_slug_key" ON "CommunityList"("slug");

-- CreateIndex
CREATE INDEX "CommunityList_ownerId_updatedAt_idx" ON "CommunityList"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "CommunityList_isPublic_updatedAt_idx" ON "CommunityList"("isPublic", "updatedAt");

-- CreateIndex
CREATE INDEX "CommunityList_isPublic_views_idx" ON "CommunityList"("isPublic", "views");

-- CreateIndex
CREATE INDEX "CommunityListItem_listId_order_idx" ON "CommunityListItem"("listId", "order");

-- CreateIndex
CREATE INDEX "CommunityListItem_animeId_idx" ON "CommunityListItem"("animeId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityListItem_listId_animeId_key" ON "CommunityListItem"("listId", "animeId");

-- CreateIndex
CREATE INDEX "CommunityListCollaborator_userId_idx" ON "CommunityListCollaborator"("userId");

-- CreateIndex
CREATE INDEX "CommunityListLike_userId_idx" ON "CommunityListLike"("userId");

-- CreateIndex
CREATE INDEX "CommunityListSave_userId_idx" ON "CommunityListSave"("userId");

-- AddForeignKey
ALTER TABLE "CommunityList" ADD CONSTRAINT "CommunityList_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListItem" ADD CONSTRAINT "CommunityListItem_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CommunityList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListItem" ADD CONSTRAINT "CommunityListItem_animeId_fkey" FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListCollaborator" ADD CONSTRAINT "CommunityListCollaborator_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CommunityList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListCollaborator" ADD CONSTRAINT "CommunityListCollaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListLike" ADD CONSTRAINT "CommunityListLike_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CommunityList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListLike" ADD CONSTRAINT "CommunityListLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListSave" ADD CONSTRAINT "CommunityListSave_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CommunityList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityListSave" ADD CONSTRAINT "CommunityListSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CommunityList" ADD COLUMN "isCollaborative" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CommunityListItem" ADD COLUMN "addedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
