import { Module, forwardRef } from '@nestjs/common';
import { EmbedService } from '@/embed/embed.service';
import { EmbedController } from '@/embed/embed.controller';
import { ScrapeService } from '@/embed/scrape/scrape.service';
import { ScrapeQueueService } from '@/embed/scrape/scrape-queue.service';
import { BrowserPool } from '@/embed/scrape/browser-pool.service';
import { MeusanimesScrapeSource } from '@/embed/scrape/meusanimes.source';
import { AnimesonlineScrapeSource } from '@/embed/scrape/animesonline.source';
import { AnimesdigitalScrapeSource } from '@/embed/scrape/animesdigital.source';
import { TopanimesScrapeSource } from '@/embed/scrape/topanimes.source';
import { AnimesorionScrapeSource } from '@/embed/scrape/animesorion.source';
import { AnimyScrapeSource } from '@/embed/scrape/animy.source';
import { NeotoonsScrapeSource } from '@/embed/scrape/neotoons.source';
import { AnimesbrasilScrapeSource } from '@/embed/scrape/animesbrasil.source';
import { KairouScrapeSource } from '@/embed/scrape/kairou.source';
import { PrismaModule } from '@/prisma/prisma.module';
import { WatchtowerModule } from '@/watchtower/watchtower.module';
import { MetricsService } from '@/metrics/metrics.service';

/**
 * EmbedModule — proxy de mídia/HTML + orquestração de scraping multi-fonte.
 *
 * Importa WatchtowerModule (forwardRef) para consumir o HealthMonitor
 * (ranking/failure dos providers) no hot path do ScrapeService.
 */
@Module({
  imports: [PrismaModule, forwardRef(() => WatchtowerModule)],
  controllers: [EmbedController],
  providers: [
    EmbedService,
    BrowserPool,
    // Scrape multi-fonte (adapters de extração + orquestrador).
    MeusanimesScrapeSource,
    AnimesonlineScrapeSource,
    AnimesdigitalScrapeSource,
    TopanimesScrapeSource,
    AnimesorionScrapeSource,
    AnimyScrapeSource,
    NeotoonsScrapeSource,
    AnimesbrasilScrapeSource,
    KairouScrapeSource,
    ScrapeService,
    ScrapeQueueService,
    MetricsService,
  ],
  exports: [
    EmbedService,
    ScrapeService,
    ScrapeQueueService,
    BrowserPool,
    MetricsService,
  ],
})
export class EmbedModule {}
