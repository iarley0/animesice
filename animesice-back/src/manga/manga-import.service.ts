import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { MangaStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { fetchBytesSafe } from './auto-ingest/auto-ingest.service';
import { convertPageImage } from './catalog-prep/convert';
import {
  MangaImportAvailabilityDto,
  MangaImportCreateDto,
  MangaImportPatchDto,
} from './manga-import.dto';
import { MangaService } from './manga.service';

const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
const DOWNLOAD_CONCURRENCY = 4;
const MAX_ERROR_LENGTH = 500;

export interface MangaImportRunResult {
  id: string;
  slug: string;
  chapters: number;
  pages: number;
  error: string | null;
}

/**
 * CRUD de receitas de importação de fontes externas genéricas: o administrador
 * informa um template de URL de páginas (com `{{page}}`), a faixa de páginas e
 * os metadados do título. As imagens são baixadas com proteção SSRF, convertidas
 * e gravadas como capítulos/páginas nativos, lidos no leitor do site.
 */
@Injectable()
export class MangaImportService implements OnModuleInit {
  private readonly logger = new Logger(MangaImportService.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly manga: MangaService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (
      process.env.NODE_ENV === 'test' ||
      process.env.MANGA_IMPORT_AUTORUN === 'false'
    ) {
      return;
    }
    try {
      const pending = await this.prisma.mangaImportSource.findMany({
        where: { enabled: true, lastImportedAt: null },
        select: { id: true },
      });
      for (const row of pending) {
        void this.run(row.id).catch((error: unknown) => {
          this.logger.warn(
            `Importação pendente ${row.id} falhou: ${String(error)}`,
          );
        });
      }
    } catch (error: unknown) {
      this.logger.warn(
        `Falha ao consultar importações pendentes: ${String(error)}`,
      );
    }
  }

  list() {
    return this.prisma.mangaImportSource.findMany({
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  async create(dto: MangaImportCreateDto) {
    this.assertTemplate(dto.pageUrlTemplate);
    const data = {
      slug: dto.slug.trim(),
      title: dto.title.trim(),
      synopsis: dto.synopsis?.trim() ?? '',
      coverUrl: dto.coverUrl?.trim() || null,
      sourceLabel: dto.sourceLabel?.trim() || null,
      pageUrlTemplate: dto.pageUrlTemplate.trim(),
      pageStart: dto.pageStart ?? 1,
      pageCount: dto.pageCount,
      zeroPad: dto.zeroPad ?? 0,
      pagesPerChapter: dto.pagesPerChapter ?? 50,
      chapterTitle: dto.chapterTitle?.trim() || 'Capítulo',
      language: (dto.language ?? 'pt-BR').trim().toLowerCase(),
      enabled: dto.enabled ?? true,
    };
    const row = await this.prisma.mangaImportSource.create({ data });
    if (data.enabled) {
      void this.run(row.id).catch((error: unknown) => {
        this.logger.warn(`Importação ${row.id} falhou: ${String(error)}`);
      });
    }
    return row;
  }

  async update(id: string, dto: MangaImportPatchDto) {
    if (dto.pageUrlTemplate !== undefined) {
      this.assertTemplate(dto.pageUrlTemplate);
    }
    const data = {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.synopsis !== undefined ? { synopsis: dto.synopsis.trim() } : {}),
      ...(dto.coverUrl !== undefined
        ? { coverUrl: dto.coverUrl?.trim() || null }
        : {}),
      ...(dto.sourceLabel !== undefined
        ? { sourceLabel: dto.sourceLabel.trim() || null }
        : {}),
      ...(dto.pageUrlTemplate !== undefined
        ? { pageUrlTemplate: dto.pageUrlTemplate.trim() }
        : {}),
      ...(dto.pageStart !== undefined ? { pageStart: dto.pageStart } : {}),
      ...(dto.pageCount !== undefined ? { pageCount: dto.pageCount } : {}),
      ...(dto.zeroPad !== undefined ? { zeroPad: dto.zeroPad } : {}),
      ...(dto.pagesPerChapter !== undefined
        ? { pagesPerChapter: dto.pagesPerChapter }
        : {}),
      ...(dto.chapterTitle !== undefined
        ? { chapterTitle: dto.chapterTitle.trim() }
        : {}),
      ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
    };
    if (!Object.keys(data).length) {
      throw new BadRequestException('Atualização vazia');
    }
    try {
      return await this.prisma.mangaImportSource.update({
        where: { id },
        data,
      });
    } catch (error: unknown) {
      if (isPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Receita de importação não encontrada');
      }
      throw error;
    }
  }

  async setAvailability(id: string, dto: MangaImportAvailabilityDto) {
    try {
      return await this.prisma.mangaImportSource.update({
        where: { id },
        data: { enabled: dto.enabled },
      });
    } catch (error: unknown) {
      if (isPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Receita de importação não encontrada');
      }
      throw error;
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.mangaImportSource.delete({ where: { id } });
      return { id, deleted: true };
    } catch (error: unknown) {
      if (isPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Receita de importação não encontrada');
      }
      throw error;
    }
  }

  /** Executa a importação de páginas para o catálogo nativo de mangás. */
  async run(id: string): Promise<MangaImportRunResult> {
    const source = await this.prisma.mangaImportSource.findUnique({
      where: { id },
    });
    if (!source) {
      throw new NotFoundException('Receita de importação não encontrada');
    }
    if (!source.enabled) {
      throw new BadRequestException('Receita de importação está desativada');
    }
    if (this.running.has(id)) {
      return {
        id,
        slug: source.slug,
        chapters: 0,
        pages: 0,
        error: 'Importação já em andamento',
      };
    }
    this.assertTemplate(source.pageUrlTemplate);

    this.running.add(id);
    let chapters = 0;
    let pages = 0;
    let error: string | null = null;
    try {
      for (
        let offset = 0;
        offset < source.pageCount;
        offset += source.pagesPerChapter
      ) {
        const count = Math.min(
          source.pagesPerChapter,
          source.pageCount - offset,
        );
        const pageNumbers = Array.from(
          { length: count },
          (_, i) => source.pageStart + offset + i,
        );
        const images = await this.downloadPages(
          source.pageUrlTemplate,
          pageNumbers,
          source.zeroPad,
        );
        const chapterNumber = Math.floor(offset / source.pagesPerChapter) + 1;
        const chapterTitle =
          source.pageCount > source.pagesPerChapter
            ? `${source.chapterTitle} ${chapterNumber}`
            : source.chapterTitle;
        const imported = await this.manga.importSeedChapter(
          source.slug,
          {
            number: chapterNumber,
            title: chapterTitle,
            language: source.language,
          },
          images,
          {
            slug: source.slug,
            title: source.title,
            synopsis: source.synopsis,
            coverUrl: source.coverUrl,
            languages: [source.language],
            status: MangaStatus.COMPLETED,
          },
        );
        if (imported) {
          chapters += 1;
          pages += images.length;
        }
      }
      await this.prisma.mangaImportSource.update({
        where: { id },
        data: { lastImportedAt: new Date(), lastError: null },
      });
    } catch (cause: unknown) {
      error =
        (cause instanceof Error ? cause.message : String(cause)).slice(
          0,
          MAX_ERROR_LENGTH,
        ) || 'Falha desconhecida na importação';
      await this.prisma.mangaImportSource.update({
        where: { id },
        data: { lastError: error },
      });
      this.logger.warn(`Importação ${source.slug} falhou: ${error}`);
    } finally {
      this.running.delete(id);
    }
    return { id, slug: source.slug, chapters, pages, error };
  }

  private assertTemplate(template: string): void {
    if (!template.includes('{{page}}')) {
      throw new BadRequestException(
        'O template de páginas deve conter o marcador {{page}}.',
      );
    }
  }

  private async downloadPages(
    template: string,
    pageNumbers: number[],
    zeroPad: number,
  ): Promise<Array<{ buffer: Buffer; mime: string }>> {
    const results: Array<{
      index: number;
      images: Array<{ buffer: Buffer; mime: string }>;
    }> = [];
    let cursor = 0;
    const workers = Array.from(
      { length: Math.min(DOWNLOAD_CONCURRENCY, pageNumbers.length) },
      async () => {
        while (cursor < pageNumbers.length) {
          const index = cursor++;
          const page = String(pageNumbers[index]).padStart(zeroPad, '0');
          const url = template.replaceAll('{{page}}', page);
          const raw = await fetchBytesSafe(url, MAX_RAW_IMAGE_BYTES);
          const slices = await convertPageImage(raw);
          results.push({
            index,
            images: slices.map((buffer) => ({ buffer, mime: 'image/webp' })),
          });
        }
      },
    );
    await Promise.all(workers);
    results.sort((a, b) => a.index - b.index);
    return results.flatMap((entry) => entry.images);
  }
}

function isPrismaCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === code
  );
}
