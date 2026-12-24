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
import {
  ArchiveComicController,
  ArchiveComicAdminController,
} from './archive-comic.controller';
import { ArchiveComicService } from './archive-comic.service';

@Module({
  controllers: [
    ArchiveComicController,
    ArchiveComicAdminController,
    MangaController,
    MangaLibraryController,
    MangaAdminController,
    MangaSyncController,
  ],
  providers: [
    MangaService,
    MangaSeedService,
    MangaSyncService,
    MangaAutoIngestService,
    ArchiveComicService,
  ],
  exports: [
    MangaService,
    MangaSeedService,
    MangaSyncService,
    MangaAutoIngestService,
    ArchiveComicService,
  ],
})
export class MangaModule {}
