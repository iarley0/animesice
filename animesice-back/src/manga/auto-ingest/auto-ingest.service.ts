/**
 * Auto-ingestão de mangá licenciada (Cycle 3) — descoberta automática, sem
 * prep manual por capítulo, no mesmo ciclo do sync (boot/tick/manual):
 *
 * Para cada fonte da allowlist em código (fail-closed: nada fora da lista é
 * buscado), baixa a listagem oficial, compara com o banco e importa só os
 * capítulos ausentes (download das páginas via fetchSafeRaw com teto de
 * bytes → conversão WebP do catalog-prep → importSeedChapter idempotente).
 *
 * Teto por execução (MANGA_AUTOINGEST_MAX_CHAPTERS, padrão 6) mantém cada
 * ciclo curto: o restante entra nos próximos ticks. Desligável com
 * MANGA_AUTOINGEST_ENABLED=false; em NODE_ENV=test nunca executa.
 */
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { fetchSafeRaw } from '@/common/ssrf';
import { convertPageImage } from '../catalog-prep/convert';
import {
  MangaService,
  type ChapterMetadata,
  type MangaMetadata,
} from '../manga.service';
import {
  lowResVariantUrl,
  parsePepperEpisodeList,
  parsePepperEpisodePage,
  PEPPER_LICENSE,
  PEPPER_MANGA_METADATA,
  PEPPER_SLUG,
  PEPPER_SOURCES,
  type PepperEpisodeRef,
  type PepperLanguageSource,
} from './pepper-source';
import {
  commonsFileUrl,
  STATIC_WORKS,
  type StaticChapterDef,
  type StaticWorkDef,
} from './static-source';

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 100;
const MAX_CHAPTER_BYTES = 40 * 1024 * 1024;
const DEFAULT_MAX_CHAPTERS = 6;

export type FetchBytes = (url: string, maxBytes: number) => Promise<Buffer>;

export async function fetchBytesSafe(
  url: string,
  maxBytes: number,
): Promise<Buffer> {
  const { response, dispatcher } = await fetchSafeRaw(
    url,
    {
      headers: {
        'user-agent': 'AnimesIce-MangaSync/1.0',
        accept: 'image/*,text/html;q=0.9,*/*;q=0.8',
      },
    },
    30_000,
  );
  try {
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const declared = Number(response.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error('resposta acima do teto de bytes');
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > maxBytes) {
      throw new Error('resposta acima do teto de bytes');
    }
    return buffer;
  } finally {
    await dispatcher.close();
  }
}

export interface AutoIngestSummary {
  imported: number;
  skipped: number;
  failures: string[];
}

function autoIngestEnabled(): boolean {
  return (
    process.env.MANGA_AUTOINGEST_ENABLED !== 'false' &&
    process.env.NODE_ENV !== 'test'
  );
}

function maxChaptersPerRun(): number {
  const parsed = Number(process.env.MANGA_AUTOINGEST_MAX_CHAPTERS);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 50
    ? parsed
    : DEFAULT_MAX_CHAPTERS;
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.length > 200 ? `${text.slice(0, 200)}…` : text;
}

@Injectable()
export class MangaAutoIngestService {
  private readonly logger = new Logger(MangaAutoIngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly manga: MangaService,
  ) {}

  private chapterId(
    number: number,
    language: string,
    slug: string = PEPPER_SLUG,
  ): string {
    return `${slug}:${String(number)}:${language.trim().toLowerCase()}`;
  }

  private async fetchImagePages(
    urls: string[],
    fetchBytes: FetchBytes,
  ): Promise<Array<{ buffer: Buffer; mime: string }>> {
    const pages: Array<{ buffer: Buffer; mime: string }> = [];
    let totalBytes = 0;
    for (const url of urls) {
      let raw: Buffer;
      try {
        raw = await fetchBytes(url, MAX_RAW_IMAGE_BYTES);
      } catch (error) {
        // hi-res pode não existir em episódios antigos: tenta a low-res.
        const fallback = lowResVariantUrl(url);
        if (fallback === url) throw error;
        raw = await fetchBytes(fallback, MAX_RAW_IMAGE_BYTES);
      }
      const converted = await convertPageImage(raw);
      for (const buffer of converted) {
        totalBytes += buffer.length;
        if (totalBytes > MAX_CHAPTER_BYTES) {
          throw new Error('capítulo excede 40 MiB após conversão');
        }
        pages.push({ buffer, mime: 'image/webp' });
        if (pages.length > MAX_PAGES) {
          throw new Error('capítulo excede 100 páginas após conversão');
        }
      }
    }
    return pages;
  }

  private async importEpisode(
    source: PepperLanguageSource,
    episode: PepperEpisodeRef,
    fetchBytes: FetchBytes,
  ): Promise<'imported' | 'skipped'> {
    const pageHtml = (await fetchBytes(episode.url, MAX_HTML_BYTES)).toString(
      'utf8',
    );
    const parsed = parsePepperEpisodePage(pageHtml, episode);
    if (parsed.images.length === 0) {
      throw new Error('nenhuma página encontrada na página do episódio');
    }
    const pages = await this.fetchImagePages(parsed.images, fetchBytes);

    const existingManga = await this.prisma.manga.findUnique({
      where: { slug: PEPPER_SLUG },
      select: { id: true },
    });
    const mangaMetadata: MangaMetadata | undefined = existingManga
      ? undefined
      : PEPPER_MANGA_METADATA;

    const metadata: ChapterMetadata = {
      number: episode.number,
      title: parsed.title,
      language: source.language,
      credits: source.credits,
      sourceUrl: episode.url,
      license: PEPPER_LICENSE,
    };
    const created = await this.manga.importSeedChapter(
      PEPPER_SLUG,
      metadata,
      pages,
      mangaMetadata,
    );
    return created ? 'imported' : 'skipped';
  }

  private async importStaticChapter(
    work: StaticWorkDef,
    chapter: StaticChapterDef,
    fetchBytes: FetchBytes,
  ): Promise<'imported' | 'skipped'> {
    const language = chapter.language ?? 'en';
    const urls = chapter.files.map((file) => commonsFileUrl(file));
    const pages = await this.fetchImagePages(urls, fetchBytes);
    if (pages.length === 0) {
      throw new Error('nenhuma página convertida');
    }
    const existingManga = await this.prisma.manga.findUnique({
      where: { slug: work.slug },
      select: { id: true },
    });
    const metadata: ChapterMetadata = {
      number: chapter.number,
      title: chapter.title,
      language,
      credits: work.metadata.credits,
      sourceUrl: work.metadata.sourceUrl,
      license: work.metadata.license,
    };
    const created = await this.manga.importSeedChapter(
      work.slug,
      metadata,
      pages,
      existingManga ? undefined : work.metadata,
    );
    return created ? 'imported' : 'skipped';
  }

  async run(
    fetchBytes: FetchBytes = fetchBytesSafe,
    staticWorks: readonly StaticWorkDef[] = STATIC_WORKS,
  ): Promise<AutoIngestSummary> {
    const summary: AutoIngestSummary = {
      imported: 0,
      skipped: 0,
      failures: [],
    };
    if (!autoIngestEnabled()) return summary;

    const importBudget = maxChaptersPerRun();
    // Tentativas extras além dos importados: um capítulo quebrado não pode
    // bloquear a fila inteira para sempre.
    const attemptBudget = importBudget * 3;
    let attempts = 0;

    // Obras estáticas em domínio público entram primeiro: são poucas e cada
    // uma é uma obra nova no catálogo; o backlog de episódios licenciados
    // vem em seguida, dentro do mesmo teto por execução.
    for (const work of staticWorks) {
      for (const chapter of work.chapters) {
        if (summary.imported >= importBudget || attempts >= attemptBudget) {
          break;
        }
        const language = chapter.language ?? 'en';
        const id = this.chapterId(chapter.number, language, work.slug);
        const existing = await this.prisma.mangaChapter.findUnique({
          where: { id },
          select: { id: true },
        });
        if (existing) {
          summary.skipped += 1;
          continue;
        }
        attempts += 1;
        try {
          const outcome = await this.importStaticChapter(
            work,
            chapter,
            fetchBytes,
          );
          if (outcome === 'imported') summary.imported += 1;
          else summary.skipped += 1;
        } catch (error) {
          summary.failures.push(`${id}: ${errorText(error)}`);
        }
      }
      if (summary.imported >= importBudget || attempts >= attemptBudget) {
        break;
      }
    }

    for (const source of PEPPER_SOURCES) {
      if (summary.imported >= importBudget || attempts >= attemptBudget) {
        break;
      }
      let episodes: PepperEpisodeRef[];
      try {
        const listHtml = (
          await fetchBytes(source.listUrl, MAX_HTML_BYTES)
        ).toString('utf8');
        episodes = parsePepperEpisodeList(listHtml, source.siteLang);
      } catch (error) {
        summary.failures.push(
          `${PEPPER_SLUG}:${source.language}: listagem: ${errorText(error)}`,
        );
        continue;
      }

      for (const episode of episodes) {
        if (summary.imported >= importBudget || attempts >= attemptBudget) {
          break;
        }
        const id = this.chapterId(episode.number, source.language);
        const existing = await this.prisma.mangaChapter.findUnique({
          where: { id },
          select: { id: true },
        });
        if (existing) {
          summary.skipped += 1;
          continue;
        }
        attempts += 1;
        try {
          const outcome = await this.importEpisode(source, episode, fetchBytes);
          if (outcome === 'imported') summary.imported += 1;
          else summary.skipped += 1;
        } catch (error) {
          summary.failures.push(`${id}: ${errorText(error)}`);
        }
      }
    }

    if (summary.imported > 0 || summary.failures.length > 0) {
      this.logger.log(
        JSON.stringify({
          event: 'manga-auto-ingest.completed',
          ...summary,
          failures: summary.failures.length,
        }),
      );
    }
    return summary;
  }
}
