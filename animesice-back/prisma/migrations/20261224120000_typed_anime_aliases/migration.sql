CREATE TYPE "AnimeAliasLocale" AS ENUM ('en', 'pt-BR', 'ja-Latn', 'ja');
CREATE TYPE "AnimeAliasKind" AS ENUM ('MAIN', 'ALIAS');

ALTER TABLE "AnimeAlias" ADD COLUMN "kind" "AnimeAliasKind" NOT NULL DEFAULT 'ALIAS';
ALTER TABLE "AnimeAlias" ADD COLUMN "normalizedTitle" TEXT;

UPDATE "AnimeAlias"
SET "kind" = CASE WHEN "isPrimary" THEN 'MAIN'::"AnimeAliasKind" ELSE 'ALIAS'::"AnimeAliasKind" END,
    "normalizedTitle" = LOWER(REGEXP_REPLACE(BTRIM("title"), '\s+', ' ', 'g'));

-- Keep one row per case-insensitive, whitespace-normalized value before adding the unique key.
WITH duplicates AS (
  SELECT "id", ROW_NUMBER() OVER (
    PARTITION BY "animeId", "locale", "normalizedTitle"
    ORDER BY "isPrimary" DESC, "createdAt", "id"
  ) AS position
  FROM "AnimeAlias"
)
DELETE FROM "AnimeAlias" AS alias
USING duplicates
WHERE alias."id" = duplicates."id" AND duplicates.position > 1;

ALTER TABLE "AnimeAlias" ALTER COLUMN "normalizedTitle" SET NOT NULL;
ALTER TABLE "AnimeAlias" DROP CONSTRAINT "AnimeAlias_locale_check";
ALTER TABLE "AnimeAlias" ALTER COLUMN "locale" TYPE "AnimeAliasLocale"
  USING "locale"::"AnimeAliasLocale";
DROP INDEX "AnimeAlias_animeId_locale_title_key";
CREATE UNIQUE INDEX "AnimeAlias_animeId_locale_normalizedTitle_key"
  ON "AnimeAlias"("animeId", "locale", "normalizedTitle");
