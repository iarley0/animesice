/**
 * Auto-ingestão de mangá (Cycle 3) — descoberta automática, sem prep manual
 * por capítulo, no mesmo ciclo do sync (boot/tick/manual):
 *
 * Para cada fonte configurada em código, baixa a listagem, compara com o
 * banco e importa só os capítulos ausentes (download das páginas via
 * fetchSafeRaw com teto de bytes → conversão WebP → importSeedChapter idempotente).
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
import { lowResVariantUrl } from './pepper-source';
import {
  commonsFileUrl,
  STATIC_WORKS,
  type StaticChapterDef,
  type StaticWorkDef,
} from './static-source';
import {
  MANGALIVRE_SITEMAP_URL,
  MANGALIVRE_SOURCES,
  mangalivreCatalogSlug,
  parseMangalivreChapterList,
  parseMangalivreChapterPages,
  parseMangalivreWorkMetadata,
  parseMangalivreWorkSitemap,
  type MangalivreChapterRef,
  type MangalivreSourceDef,
} from './mangalivre-source';

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 100;
const MAX_CHAPTER_BYTES = 40 * 1024 * 1024;
const MAX_WORK_PAGES_PER_RUN = 25;
const MAX_FAILURE_DETAILS = 10;
const MAX_FAILURE_DETAIL_LENGTH = 240;
const MANGALIVRE_CURSOR_KEY = 'manga.autoIngest.mangalivreCursor';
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
  failureCount: number;
  failures: string[];
  failuresTruncated: boolean;
  mangalivreDiscovered?: number;
  mangalivreAttempted?: number;
  mangalivrePagesFetched?: number;
  mangalivreImported?: number;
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
  const safe = text
    .replace(/https?:\/\/\S+/g, '[url]')
    .replace(/[\r\n\t]/g, ' ');
  return safe.length > MAX_FAILURE_DETAIL_LENGTH
    ? `${safe.slice(0, MAX_FAILURE_DETAIL_LENGTH - 1)}…`
    : safe;
}

function recordFailure(summary: AutoIngestSummary, detail: string): void {
  summary.failureCount = (summary.failureCount ?? 0) + 1;
  if (summary.failures.length < MAX_FAILURE_DETAILS) {
    summary.failures.push(errorText(detail));
  } else {
    summary.failuresTruncated = true;
  }
}

@Injectable()
export class MangaAutoIngestService {
  private readonly logger = new Logger(MangaAutoIngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly manga: MangaService,
  ) {}

  private chapterId(number: number, language: string, slug: string): string {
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
        // Tenta a variante low-res quando aplicável.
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

  private async importMangalivreChapter(
    source: MangalivreSourceDef,
    chapter: MangalivreChapterRef,
    mangaMetadata: MangaMetadata,
    fetchBytes: FetchBytes,
  ): Promise<'imported' | 'skipped'> {
    const existingManga = await this.prisma.manga.findUnique({
      where: { slug: source.slug },
      select: { id: true, enabled: true },
    });
    if (existingManga?.enabled === false) return 'skipped';

    const chapterHtml = (
      await fetchBytes(chapter.url, MAX_HTML_BYTES)
    ).toString('utf8');
    const images = parseMangalivreChapterPages(chapterHtml, chapter);
    if (images.length === 0) {
      throw new Error('nenhuma página encontrada na página do capítulo');
    }
    const pages = await this.fetchImagePages(images, fetchBytes);
    const metadata: ChapterMetadata = {
      number: chapter.number,
      title: chapter.title,
      language: chapter.language,
    };
    const created = await this.manga.importSeedChapter(
      source.slug,
      metadata,
      pages,
      existingManga ? undefined : mangaMetadata,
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
    mangalivreSources: readonly MangalivreSourceDef[] = MANGALIVRE_SOURCES,
  ): Promise<AutoIngestSummary> {
    const summary: AutoIngestSummary = {
      imported: 0,
      skipped: 0,
      failureCount: 0,
      failures: [],
      failuresTruncated: false,
    };
    if (!autoIngestEnabled()) return summary;

    const importBudget = maxChaptersPerRun();
    // Tentativas extras além dos importados: um capítulo quebrado não pode
    // bloquear a fila inteira para sempre.
    const attemptBudget = importBudget * 3;
    let attempts = 0;

    // Ordem por execução: obras estáticas primeiro (são poucas e cada uma é
    // uma obra nova no catálogo), depois a descoberta MangaLivre, dentro do
    // mesmo teto por execução.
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
          recordFailure(
            summary,
            `auto-ingest: seed ${id}: ${errorText(error)}`,
          );
        }
      }
      if (summary.imported >= importBudget || attempts >= attemptBudget) {
        break;
      }
    }

    if (
      mangalivreSources.length > 0 &&
      summary.imported < importBudget &&
      attempts < attemptBudget
    ) {
      type MangalivreCandidate = MangalivreSourceDef & {
        configured: boolean;
      };
      const candidates: MangalivreCandidate[] = mangalivreSources.map(
        (source) => ({ ...source, configured: true }),
      );
      const seenSlugs = new Set(candidates.map((candidate) => candidate.slug));

      let sitemapUrl: string;
      try {
        sitemapUrl = `${new URL(mangalivreSources[0]!.workUrl).origin}/wp-manga-sitemap.xml`;
      } catch {
        sitemapUrl = MANGALIVRE_SITEMAP_URL;
      }
      try {
        const sitemapXml = (
          await fetchBytes(sitemapUrl, MAX_HTML_BYTES)
        ).toString('utf8');
        for (const workUrl of parseMangalivreWorkSitemap(sitemapXml)) {
          const sourceSlug = /\/manga\/([^/]+)\//.exec(workUrl)?.[1];
          if (!sourceSlug) continue;
          const slug = mangalivreCatalogSlug(sourceSlug);
          if (!slug || seenSlugs.has(slug)) continue;
          seenSlugs.add(slug);
          candidates.push({
            slug,
            workUrl,
            language: 'pt-BR',
            configured: false,
          });
        }
      } catch (error) {
        recordFailure(
          summary,
          `auto-ingest: mangalivre sitemap: ${errorText(error)}`,
        );
      }

      summary.mangalivreDiscovered = candidates.length;
      summary.mangalivreImported = 0;
      summary.mangalivreAttempted = 0;
      summary.mangalivrePagesFetched = 0;

      const slugs = candidates.map((candidate) => candidate.slug);
      let mangaRows: Array<{ id: string; slug: string; enabled: boolean }> = [];
      let mangaLookupFailed = false;
      try {
        mangaRows = await this.prisma.manga.findMany({
          where: { slug: { in: slugs } },
          select: { id: true, slug: true, enabled: true },
        });
      } catch (error) {
        mangaLookupFailed = true;
        recordFailure(
          summary,
          `auto-ingest: manga lookup: ${errorText(error)}`,
        );
      }
      const mangaIdBySlug = new Map<string, string>();
      const enabledBySlug = new Map<string, boolean>();
      for (const row of mangaRows) {
        mangaIdBySlug.set(row.slug, row.id);
        enabledBySlug.set(row.slug, row.enabled);
      }
      const discoveredCandidates = candidates
        .filter((candidate) => !candidate.configured)
        .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
      const configuredCandidates = candidates.filter(
        (candidate) => candidate.configured,
      );
      let cursorSlug: string | null = null;
      try {
        const cursor = await this.prisma.siteSetting.findUnique({
          where: { key: MANGALIVRE_CURSOR_KEY },
          select: { value: true },
        });
        cursorSlug = cursor?.value ?? null;
      } catch (error) {
        recordFailure(summary, `auto-ingest: cursor read: ${errorText(error)}`);
      }
      const nextIndex = cursorSlug
        ? discoveredCandidates.findIndex(
            (candidate) => candidate.slug > cursorSlug,
          )
        : 0;
      const rotationStart = nextIndex < 0 ? 0 : nextIndex;
      const orderedCandidates = [
        ...configuredCandidates,
        ...discoveredCandidates.slice(rotationStart),
        ...discoveredCandidates.slice(0, rotationStart),
      ];

      let visitedCandidates = 0;
      let lastVisitedDiscovered: string | undefined;
      let workPagesFetched = 0;
      try {
        if (mangaLookupFailed && discoveredCandidates.length > 0) {
          lastVisitedDiscovered = discoveredCandidates[rotationStart]!.slug;
        }
        for (const candidate of mangaLookupFailed ? [] : orderedCandidates) {
          if (
            summary.imported >= importBudget ||
            attempts >= attemptBudget ||
            visitedCandidates >= MAX_WORK_PAGES_PER_RUN
          ) {
            break;
          }
          visitedCandidates += 1;
          if (!candidate.configured) lastVisitedDiscovered = candidate.slug;
          if (enabledBySlug.get(candidate.slug) === false) {
            summary.skipped += 1;
            continue;
          }
          summary.mangalivreAttempted = (summary.mangalivreAttempted ?? 0) + 1;
          let chapters: MangalivreChapterRef[];
          let workMetadata: MangaMetadata;
          try {
            const listHtml = (
              await fetchBytes(candidate.workUrl, MAX_HTML_BYTES)
            ).toString('utf8');
            workPagesFetched += 1;
            summary.mangalivrePagesFetched = workPagesFetched;
            chapters = parseMangalivreChapterList(
              listHtml,
              candidate.workUrl,
              candidate.language,
            );
            workMetadata = parseMangalivreWorkMetadata(
              listHtml,
              candidate.slug,
              candidate.language,
            );
          } catch (error) {
            recordFailure(
              summary,
              `auto-ingest: ${candidate.slug}:${candidate.language}: listagem: ${errorText(error)}`,
            );
            continue;
          }

          if (chapters.length === 0) {
            recordFailure(
              summary,
              `auto-ingest: ${candidate.slug}:${candidate.language}: listagem: nenhum capítulo encontrado`,
            );
            continue;
          }

          const mangaId = mangaIdBySlug.get(candidate.slug);
          let existingChapterIds = new Set<string>();
          try {
            if (mangaId) {
              const rows = await this.prisma.mangaChapter.findMany({
                where: { mangaId },
                select: { id: true },
              });
              existingChapterIds = new Set(rows.map((row) => row.id));
            }
          } catch (error) {
            recordFailure(
              summary,
              `auto-ingest: ${candidate.slug}: chapter lookup: ${errorText(error)}`,
            );
            continue;
          }
          const missingChapter = chapters.find(
            (chapter) =>
              !existingChapterIds.has(
                this.chapterId(
                  chapter.number,
                  chapter.language,
                  candidate.slug,
                ),
              ),
          );
          if (!missingChapter) {
            summary.skipped += 1;
            continue;
          }

          attempts += 1;
          try {
            const outcome = await this.importMangalivreChapter(
              candidate,
              missingChapter,
              workMetadata,
              fetchBytes,
            );
            if (outcome === 'imported') {
              summary.imported += 1;
              summary.mangalivreImported =
                (summary.mangalivreImported ?? 0) + 1;
            } else {
              summary.skipped += 1;
            }
          } catch (error) {
            const id = this.chapterId(
              missingChapter.number,
              missingChapter.language,
              candidate.slug,
            );
            recordFailure(summary, `auto-ingest: ${id}: ${errorText(error)}`);
          }
        }
      } finally {
        if (lastVisitedDiscovered) {
          try {
            await this.prisma.siteSetting.upsert({
              where: { key: MANGALIVRE_CURSOR_KEY },
              update: { value: lastVisitedDiscovered },
              create: {
                key: MANGALIVRE_CURSOR_KEY,
                value: lastVisitedDiscovered,
              },
            });
          } catch (error) {
            recordFailure(
              summary,
              `auto-ingest: cursor write: ${errorText(error)}`,
            );
          }
        }
      }
    }

    if (summary.imported > 0 || summary.failureCount > 0) {
      const { failures, ...counts } = summary;
      this.logger.log(
        JSON.stringify({
          event: 'manga-auto-ingest.completed',
          ...counts,
          failureDetails: failures,
        }),
      );
    }
    return summary;
  }
}
