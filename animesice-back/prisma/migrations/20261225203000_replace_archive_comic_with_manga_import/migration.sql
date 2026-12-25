-- Migração única dos registros de leitura externa para o catálogo nativo de
-- mangás. A aplicação não conhece nenhum host externo: a receita de importação
-- abaixo é apenas o dado já cadastrado no banco de produção, traduzido para o
-- formato genérico de páginas (URL template + contagem).

INSERT INTO "Manga" ("id", "slug", "title", "synopsis", "coverUrl", "status", "enabled", "languages", "updatedAt")
SELECT
  gen_random_uuid()::text,
  "identifier",
  "title",
  "synopsis",
  'https://ia800807.us.archive.org/BookReader/BookReaderImages.php?zip=/14/items/ordem-paranormal-o-segredo-na-floresta-parte-1/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2.zip&file=Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_0000.jp2&id=ordem-paranormal-o-segredo-na-floresta-parte-1&scale=1&rotate=0',
  'COMPLETED',
  "enabled",
  ARRAY['pt-BR'],
  NOW()
FROM "ArchiveComic"
ON CONFLICT ("slug") DO NOTHING;

CREATE TABLE "MangaImportSource" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "synopsis" TEXT NOT NULL DEFAULT '',
    "coverUrl" TEXT,
    "sourceLabel" TEXT,
    "pageUrlTemplate" TEXT NOT NULL,
    "pageStart" INTEGER NOT NULL DEFAULT 1,
    "pageCount" INTEGER NOT NULL,
    "zeroPad" INTEGER NOT NULL DEFAULT 0,
    "pagesPerChapter" INTEGER NOT NULL DEFAULT 50,
    "chapterTitle" TEXT NOT NULL DEFAULT 'Capítulo',
    "language" TEXT NOT NULL DEFAULT 'pt-BR',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastImportedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MangaImportSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MangaImportSource_slug_language_key" ON "MangaImportSource"("slug", "language");

INSERT INTO "MangaImportSource" (
  "id", "slug", "title", "synopsis", "coverUrl", "sourceLabel",
  "pageUrlTemplate", "pageStart", "pageCount", "zeroPad",
  "pagesPerChapter", "chapterTitle", "language", "enabled", "updatedAt"
)
SELECT
  gen_random_uuid()::text,
  "identifier",
  "title",
  "synopsis",
  'https://ia800807.us.archive.org/BookReader/BookReaderImages.php?zip=/14/items/ordem-paranormal-o-segredo-na-floresta-parte-1/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2.zip&file=Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_{{page}}.jp2&id=ordem-paranormal-o-segredo-na-floresta-parte-1&scale=1&rotate=0',
  "sourceLabel",
  'https://ia800807.us.archive.org/BookReader/BookReaderImages.php?zip=/14/items/ordem-paranormal-o-segredo-na-floresta-parte-1/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2.zip&file=Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_{{page}}.jp2&id=ordem-paranormal-o-segredo-na-floresta-parte-1&scale=1&rotate=0',
  0,
  177,
  4,
  50,
  'Parte 1',
  'pt-BR',
  "enabled",
  NOW()
FROM "ArchiveComic"
ON CONFLICT ("slug", "language") DO NOTHING;

DROP TABLE IF EXISTS "ArchiveComic";
