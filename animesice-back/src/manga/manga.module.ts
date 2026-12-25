import { Module } from '@nestjs/common';
import {
  MangaController,
  MangaLibraryController,
  MangaAdminController,
} from './manga.controller';
import { MangaService } from './manga.service';
import { MangaSeedService } from './manga-seed.service';
import { MangaSyncController } from './manga-sync.controller';
import { MangaSyncService } from './manga-sync.service';
import { MangaAutoIngestService } from './auto-ingest/auto-ingest.service';
import { MangaImportController } from './manga-import.controller';
import { MangaImportService } from './manga-import.service';

@Module({
  controllers: [
    MangaController,
    MangaLibraryController,
    MangaAdminController,
    MangaSyncController,
    MangaImportController,
  ],
  providers: [
    MangaService,
    MangaSeedService,
    MangaSyncService,
    MangaAutoIngestService,
    MangaImportService,
  ],
  exports: [
    MangaService,
    MangaSeedService,
    MangaSyncService,
    MangaAutoIngestService,
    MangaImportService,
  ],
})
export class MangaModule {}
