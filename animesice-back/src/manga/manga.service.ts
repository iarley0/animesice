import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { MangaChapter, MangaStatus, Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { validateImage } from './manga-image';

export type MangaMetadata = {
  slug: string;
  title: string;
  alternativeTitles?: string[];
  synopsis: string;
  author?: string;
  artist?: string;
  genres?: string[];
  languages?: string[];
  status: MangaStatus;
  credits: string;
  sourceUrl: string;
  license: string;
};
export type ChapterMetadata = {
  number: number;
  title: string;
  language: string;
  credits: string;
  sourceUrl: string;
  license: string;
};
export type MangaCatalogQuery = {
  q?: string;
  genre?: string;
  language?: string;
  status?: MangaStatus;
  sort?: 'updated' | 'popular' | 'title';
  page?: number | string;
};
const MAX_CHAPTER_BYTES = 40 * 1024 * 1024;
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const MAX_PAGES = 100;

@Injectable()
export class MangaService {
  constructor(private readonly prisma: PrismaService) {}

  private validateCredits(data: {
    credits: string;
    sourceUrl: string;
    license: string;
  }): void {
    let source: URL | undefined;
    try {
      source = new URL(data.sourceUrl);
    } catch {
      source = undefined;
    }
    if (
      !data.credits?.trim() ||
      !data.license?.trim() ||
      !source ||
      !['http:', 'https:'].includes(source.protocol) ||
      !source.hostname ||
      Boolean(source.username || source.password)
    ) {
      throw new BadRequestException(
        'Créditos, licença e URL de origem são obrigatórios.',
      );
    }
  }

  private chapterId(slug: string, number: number, language: string): string {
    if (!Number.isFinite(number) || number < 0 || !language.trim())
      throw new BadRequestException('Número/idioma inválido.');
    return `${slug}:${String(Number(number))}:${language.trim().toLowerCase()}`;
  }

  private normalizeMangaData(
    metadata: MangaMetadata,
  ): Prisma.MangaCreateManyInput {
    this.validateCredits(metadata);
    if (!metadata.slug.trim() || !metadata.title.trim())
      throw new BadRequestException('Slug e título são obrigatórios.');
    return {
      slug: metadata.slug.trim(),
      title: metadata.title.trim(),
      alternativeTitles: metadata.alternativeTitles ?? [],
      synopsis: metadata.synopsis ?? '',
      author: metadata.author?.trim() || null,
      artist: metadata.artist?.trim() || null,
      genres: (metadata.genres ?? []).map((v) => v.trim()).filter(Boolean),
      languages: (metadata.languages ?? [])
        .map((v) => v.trim())
        .filter(Boolean),
      status: metadata.status,
      credits: metadata.credits.trim(),
      sourceUrl: metadata.sourceUrl.trim(),
      license: metadata.license.trim(),
    };
  }

  async createManga(metadata: MangaMetadata) {
    return this.prisma.manga.create({
      data: this.normalizeMangaData(metadata),
    });
  }

  private async validateChapterPages(
    pages: Iterable<{ buffer: Buffer; mime: string }>,
  ): Promise<
    {
      buffer: Buffer;
      mime: string;
      width: number;
      height: number;
      hash: string;
    }[]
  > {
    const validated: {
      buffer: Buffer;
      mime: string;
      width: number;
      height: number;
      hash: string;
    }[] = [];
    let totalBytes = 0;
    for (const page of pages) {
      if (validated.length >= MAX_PAGES || page.buffer.length > MAX_PAGE_BYTES)
        throw new BadRequestException('Limite de páginas/tamanho excedido.');
      totalBytes += page.buffer.length;
      if (totalBytes > MAX_CHAPTER_BYTES)
        throw new BadRequestException('Capítulo excede o limite de tamanho.');
      const dimensions = await validateImage(page.buffer, page.mime);
      validated.push({
        ...page,
        ...dimensions,
        hash: createHash('sha256').update(page.buffer).digest('hex'),
      });
    }
    if (!validated.length)
      throw new BadRequestException('Capítulo sem páginas.');
    return validated;
  }

  private async notifyNewChapter(
    tx: Prisma.TransactionClient,
    mangaId: string,
    slug: string,
    chapterId: string,
    metadata: ChapterMetadata,
    mangaTitle: string,
  ): Promise<void> {
    const obra = mangaTitle?.trim() || slug;
    const followers = await tx.mangaEntry.findMany({
      where: {
        mangaId,
        following: true,
        OR: [
          {
            user: {
              notificationPreferences: {
                none: { typeId: 'SYSTEM', channel: 'IN_APP' },
              },
            },
          },
          {
            user: {
              notificationPreferences: {
                some: {
                  typeId: 'SYSTEM',
                  channel: 'IN_APP',
                  enabled: true,
                },
              },
            },
          },
        ],
      },
      select: { userId: true },
    });
    for (let offset = 0; offset < followers.length; offset += 500) {
      await tx.notification.createMany({
        data: followers.slice(offset, offset + 500).map(({ userId }) => ({
          userId,
          type: 'SYSTEM',
          title: `Novo capítulo ${metadata.number} de ${obra}`,
          body: `${obra} — Capítulo ${metadata.number}: ${metadata.title.trim()} — ${metadata.language.trim()}`,
          linkUrl: `/mangas/${slug}/ler/${chapterId}`,
          targetId: chapterId,
        })),
      });
    }
  }

  async refreshManga(
    tx: Prisma.TransactionClient,
    mangaId: string,
  ): Promise<void> {
    const manga = await tx.manga.findUnique({
      where: { id: mangaId },
      select: { slug: true },
    });
    if (!manga) return;
    const [chapters, firstPage] = await Promise.all([
      tx.mangaChapter.findMany({
        where: { mangaId, enabled: true },
        select: { language: true },
      }),
      tx.mangaPage.findFirst({
        where: { enabled: true, chapter: { mangaId, enabled: true } },
        orderBy: [
          { chapter: { number: 'asc' } },
          { chapter: { language: 'asc' } },
          { order: 'asc' },
          { id: 'asc' },
        ],
        select: { id: true },
      }),
    ]);
    const languages = [
      ...new Set(chapters.map((c) => c.language.trim()).filter(Boolean)),
    ].sort();
    await tx.$executeRaw`UPDATE "MangaProgress" p
      SET "page" = GREATEST(1, LEAST(p."page", GREATEST(counts.page_count, 1))),
          "completed" = p."completed" OR (counts.page_count > 0 AND p."page" >= counts.page_count)
      FROM (SELECT c."id", COUNT(pg."id")::integer AS page_count
            FROM "MangaChapter" c LEFT JOIN "MangaPage" pg ON pg."chapterId" = c."id" AND pg."enabled" = true
            WHERE c."mangaId" = ${mangaId} GROUP BY c."id") counts
      WHERE p."chapterId" = counts."id" AND p."mangaId" = ${mangaId}`;
    await tx.manga.update({
      where: { id: mangaId },
      data: {
        languages,
        coverUrl: firstPage
          ? `/api/mangas/${manga.slug}/pages/${firstPage.id}`
          : null,
        updatedAt: new Date(),
      },
    });
  }

  async importChapter(
    slug: string,
    metadata: ChapterMetadata,
    pages: Iterable<{ buffer: Buffer; mime: string }>,
  ): Promise<MangaChapter> {
    this.validateCredits(metadata);
    if (!metadata.title.trim())
      throw new BadRequestException('Título do capítulo obrigatório.');
    const id = this.chapterId(slug, metadata.number, metadata.language);
    const validated = await this.validateChapterPages(pages);

    return this.prisma.$transaction(async (tx) => {
      const [manga] = await tx.$queryRaw<
        Array<{ id: string; enabled: boolean; title: string }>
      >`SELECT "id", "enabled", "title" FROM "Manga" WHERE "slug" = ${slug} FOR UPDATE`;
      if (!manga?.enabled) throw new NotFoundException('Manga não encontrado.');
      const previous = await tx.mangaChapter.findUnique({
        where: { id },
        include: {
          pages: { orderBy: { order: 'asc' }, select: { hash: true } },
        },
      });
      const isNew = !previous;
      await tx.mangaChapter.upsert({
        where: { id },
        create: {
          id,
          mangaId: manga.id,
          number: metadata.number,
          title: metadata.title.trim(),
          language: metadata.language.trim().toLowerCase(),
          credits: metadata.credits.trim(),
          sourceUrl: metadata.sourceUrl.trim(),
          license: metadata.license.trim(),
        },
        update: {
          number: metadata.number,
          title: metadata.title.trim(),
          language: metadata.language.trim().toLowerCase(),
          credits: metadata.credits.trim(),
          sourceUrl: metadata.sourceUrl.trim(),
          license: metadata.license.trim(),
          enabled: true,
        },
      });
      const samePages =
        previous?.pages.length === validated.length &&
        previous.pages.every((page, i) => page.hash === validated[i]?.hash);
      if (!samePages) {
        await tx.mangaPage.deleteMany({ where: { chapterId: id } });
        await tx.mangaPage.createMany({
          data: validated.map((page, i) => ({
            chapterId: id,
            order: i + 1,
            bytes: new Uint8Array(page.buffer),
            mime: page.mime,
            width: page.width,
            height: page.height,
            hash: page.hash,
          })),
        });
      }
      if (isNew) {
        await this.notifyNewChapter(
          tx,
          manga.id,
          slug,
          id,
          metadata,
          manga.title,
        );
      }
      await this.refreshManga(tx, manga.id);
      return tx.mangaChapter.findUniqueOrThrow({ where: { id } });
    });
  }

  /**
   * Imports a chapter for seeding, creating the parent Manga atomically inside
   * the same transaction when missing, without overwriting or reactivating
   * curated records and without decoding pages for already existing chapters.
   */
  async importSeedChapter(
    slug: string,
    metadata: ChapterMetadata,
    pages: Iterable<{ buffer: Buffer; mime: string }>,
    mangaMetadata?: MangaMetadata,
  ): Promise<MangaChapter | null> {
    this.validateCredits(metadata);
    if (!metadata.title.trim())
      throw new BadRequestException('Título do capítulo obrigatório.');
    const normalizedSlug = slug.trim();
    if (!normalizedSlug)
      throw new BadRequestException('Slug da obra obrigatório.');
    const normalizedManga = mangaMetadata
      ? this.normalizeMangaData(mangaMetadata)
      : undefined;
    if (normalizedManga && normalizedManga.slug !== normalizedSlug)
      throw new BadRequestException('Slug da obra diverge do capítulo.');

    const id = this.chapterId(
      normalizedSlug,
      metadata.number,
      metadata.language,
    );
    const [existingManga, existingChapter] = await Promise.all([
      this.prisma.manga.findUnique({
        where: { slug: normalizedSlug },
        select: { id: true, enabled: true },
      }),
      this.prisma.mangaChapter.findUnique({
        where: { id },
        select: { id: true },
      }),
    ]);
    if (existingChapter || (existingManga && !existingManga.enabled))
      return null;

    const validated = await this.validateChapterPages(pages);

    return this.prisma.$transaction(
      async (tx) => {
        if (normalizedManga) {
          await tx.manga.createMany({
            data: [normalizedManga],
            skipDuplicates: true,
          });
        }
        const [manga] = await tx.$queryRaw<
          Array<{ id: string; enabled: boolean; title: string }>
        >`SELECT "id", "enabled", "title" FROM "Manga" WHERE "slug" = ${normalizedSlug} FOR UPDATE`;
        if (!manga) throw new NotFoundException('Manga não encontrado.');
        if (!manga.enabled) return null;

        const previous = await tx.mangaChapter.findUnique({
          where: { id },
          select: { id: true },
        });
        if (previous) return null;

        const created = await tx.mangaChapter.create({
          data: {
            id,
            mangaId: manga.id,
            number: metadata.number,
            title: metadata.title.trim(),
            language: metadata.language.trim().toLowerCase(),
            credits: metadata.credits.trim(),
            sourceUrl: metadata.sourceUrl.trim(),
            license: metadata.license.trim(),
          },
        });
        await tx.mangaPage.createMany({
          data: validated.map((page, i) => ({
            chapterId: id,
            order: i + 1,
            bytes: new Uint8Array(page.buffer),
            mime: page.mime,
            width: page.width,
            height: page.height,
            hash: page.hash,
          })),
        });
        await this.notifyNewChapter(
          tx,
          manga.id,
          normalizedSlug,
          id,
          metadata,
          manga.title,
        );
        await this.refreshManga(tx, manga.id);
        return created;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }

  async latestChapters(limit = 12) {
    const safeLimit = Number.isFinite(limit)
      ? Math.min(24, Math.max(1, Math.floor(limit)))
      : 12;
    const rows = await this.prisma.mangaChapter.findMany({
      where: {
        enabled: true,
        manga: { enabled: true },
        pages: { some: { enabled: true } },
      },
      orderBy: [{ publishedAt: 'desc' }],
      take: safeLimit,
      select: {
        id: true,
        number: true,
        title: true,
        language: true,
        publishedAt: true,
        manga: { select: { slug: true, title: true, coverUrl: true } },
        _count: { select: { pages: { where: { enabled: true } } } },
      },
    });
    return rows.map((row) => ({
      chapterId: row.id,
      number: row.number,
      title: row.title,
      language: row.language,
      pageCount: row._count.pages,
      publishedAt: row.publishedAt,
      manga: row.manga,
    }));
  }

  async catalog(query: MangaCatalogQuery) {
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const pageSize = 24;
    const where: Prisma.MangaWhereInput = {
      enabled: true,
      chapters: { some: { enabled: true } },
      ...(query.q?.trim()
        ? {
            OR: [
              { title: { contains: query.q.trim(), mode: 'insensitive' } },
              { alternativeTitles: { has: query.q.trim() } },
            ],
          }
        : {}),
      ...(query.genre?.trim() ? { genres: { has: query.genre.trim() } } : {}),
      ...(query.language?.trim()
        ? {
            chapters: {
              some: {
                enabled: true,
                language: {
                  equals: query.language.trim(),
                  mode: 'insensitive',
                },
              },
            },
          }
        : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const sort = query.sort ?? 'updated';
    const [total, genres, languages] = await Promise.all([
      this.prisma.manga.count({ where }),
      this.prisma.$queryRaw<
        Array<{ genre: string }>
      >`SELECT DISTINCT genre FROM "Manga" m JOIN "MangaChapter" c ON c."mangaId"=m."id" CROSS JOIN LATERAL unnest(m."genres") AS genre WHERE m."enabled"=true AND c."enabled"=true AND btrim(genre)<>'' ORDER BY genre`,
      this.prisma.$queryRaw<
        Array<{ language: string }>
      >`SELECT DISTINCT c."language" FROM "MangaChapter" c JOIN "Manga" m ON m."id" = c."mangaId" WHERE c."enabled" = true AND m."enabled" = true AND c."language" <> '' ORDER BY c."language"`,
    ]);
    const items =
      sort === 'popular'
        ? await this.prisma.$queryRaw<
            Array<{ id: string }>
          >`SELECT m."id" FROM "Manga" m LEFT JOIN "MangaEntry" e ON e."mangaId"=m."id" AND (e."following" OR e."favorite") WHERE m."enabled"=true AND EXISTS (SELECT 1 FROM "MangaChapter" c WHERE c."mangaId"=m."id" AND c."enabled"=true) AND (${query.q?.trim() ?? null}::text IS NULL OR m."title" ILIKE '%' || ${query.q?.trim() ?? ''} || '%' OR ${query.q?.trim() ?? ''}=ANY(m."alternativeTitles")) AND (${query.genre?.trim() ?? null}::text IS NULL OR ${query.genre?.trim() ?? ''}=ANY(m."genres")) AND (${query.language?.trim() ?? null}::text IS NULL OR EXISTS (SELECT 1 FROM "MangaChapter" c WHERE c."mangaId"=m."id" AND c."enabled"=true AND lower(c."language")=lower(${query.language?.trim() ?? ''}))) AND (${query.status ?? null}::"MangaStatus" IS NULL OR m."status"=${query.status ?? 'ONGOING'}::"MangaStatus") GROUP BY m."id" ORDER BY COUNT(DISTINCT e."userId") DESC, m."updatedAt" DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`.then(
            async (rows) => {
              const records = await this.prisma.manga.findMany({
                where: { id: { in: rows.map((r) => r.id) } },
              });
              const byId = new Map(records.map((m) => [m.id, m]));
              return rows.flatMap((r) => {
                const item = byId.get(r.id);
                return item ? [item] : [];
              });
            },
          )
        : await this.prisma.manga.findMany({
            where,
            skip: (page - 1) * pageSize,
            take: pageSize,
            orderBy:
              sort === 'title' ? { title: 'asc' } : { updatedAt: 'desc' },
          });
    return {
      items,
      total,
      page,
      pageSize,
      genres: genres.map((row) => row.genre.trim()).filter(Boolean),
      languages: [
        ...new Set(languages.map((row) => row.language.trim()).filter(Boolean)),
      ].sort(),
    };
  }
}
