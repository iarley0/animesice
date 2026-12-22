ALTER TABLE "MangaPage"
  ADD COLUMN "storageKey" TEXT,
  ADD COLUMN "size" INTEGER,
  ALTER COLUMN "bytes" DROP NOT NULL;

UPDATE "MangaPage"
SET "size" = octet_length("bytes")
WHERE "bytes" IS NOT NULL AND "size" IS NULL;
