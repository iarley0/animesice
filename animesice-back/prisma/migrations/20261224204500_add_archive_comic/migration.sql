-- CreateTable
CREATE TABLE "ArchiveComic" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL DEFAULT 'HQ externa via Internet Archive',
    "synopsis" TEXT NOT NULL,
    "sourceLabel" TEXT NOT NULL DEFAULT 'Internet Archive',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArchiveComic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveComic_identifier_key" ON "ArchiveComic"("identifier");

-- CreateIndex
CREATE INDEX "ArchiveComic_enabled_sort_updatedAt_idx" ON "ArchiveComic"("enabled", "sort", "updatedAt");
