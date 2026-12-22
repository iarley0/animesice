import {
  BadRequestException,
  Body,
  Controller,
  CanActivate,
  Delete,
  ExecutionContext,
  Get,
  Headers,
  HttpCode,
  InternalServerErrorException,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { PrismaService } from '@/prisma/prisma.service';
import { MangaService } from './manga.service';
import { MangaImageStore } from './manga-image-store.service';
import { Audit } from '@/auth/decorators/audit.decorator';
import {
  MangaAdminDto,
  MangaPatchDto,
  AvailabilityDto,
  EntryPatchDto,
  ProgressDto,
  ChapterImportDto,
  CatalogQueryDto,
  LatestChaptersQueryDto,
} from './manga.dto';

const strict = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
class MangaUploadLengthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const length = Number(request.headers['content-length']);
    if (
      !Number.isSafeInteger(length) ||
      length < 1 ||
      length > 40 * 1024 * 1024
    ) {
      throw new BadRequestException(
        'Content-Length ausente ou upload excede 40 MiB',
      );
    }
    return true;
  }
}

@Controller('mangas')
export class MangaController {
  constructor(
    private readonly svc: MangaService,
    private readonly prisma: PrismaService,
    private readonly store: MangaImageStore,
  ) {}

  @Get()
  @UsePipes(strict)
  catalog(@Query() q: CatalogQueryDto) {
    return this.svc.catalog(q);
  }

  // Declarada antes de `:slug` para não ser capturada como slug da obra.
  @Get('latest-chapters')
  @UsePipes(strict)
  latestChapters(@Query() q: LatestChaptersQueryDto) {
    return this.svc.latestChapters(q.limit ?? 12);
  }

  @Get(':slug') async detail(
    @Param('slug') slug: string,
    @Headers('if-none-match') match: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const m = await this.prisma.manga.findFirst({
      where: { slug, enabled: true, chapters: { some: { enabled: true } } },
      include: {
        chapters: {
          where: { enabled: true },
          include: {
            _count: { select: { pages: { where: { enabled: true } } } },
          },
          orderBy: [{ number: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!m) throw new NotFoundException('Manga não encontrado');
    if (!m.chapters.length) throw new NotFoundException('Manga não encontrado');
    const chapters = m.chapters.map(({ _count, ...chapter }) => ({
      ...chapter,
      pageCount: _count.pages,
    }));
    const { chapters: _chapters, ...manga } = m;
    const response = { ...manga, chapters };
    const etag = `"${createHash('sha256').update(JSON.stringify(response)).digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=60, must-revalidate');
    if (match === etag) {
      res.status(304).end();
      return;
    }
    res.json(response);
  }

  @Get(':slug/chapters/:id') async chapter(
    @Param('slug') slug: string,
    @Param('id') id: string,
  ) {
    const c = await this.prisma.mangaChapter.findFirst({
      where: { id, enabled: true, manga: { slug, enabled: true } },
      include: {
        pages: {
          where: { enabled: true },
          orderBy: { order: 'asc' },
          select: { id: true, width: true, height: true },
        },
      },
    });
    if (!c) throw new NotFoundException('Capítulo não encontrado');
    const { pages, ...chapter } = c;
    return {
      ...chapter,
      pageCount: pages.length,
      pages: pages.map((p) => ({
        url: `/api/mangas/${encodeURIComponent(slug)}/pages/${p.id}`,
        width: p.width,
        height: p.height,
      })),
    };
  }

  @Get(':slug/pages/:id') async page(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Headers('if-none-match') match: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const p = await this.prisma.mangaPage.findFirst({
      where: {
        id,
        enabled: true,
        chapter: { enabled: true, manga: { slug, enabled: true } },
      },
      select: {
        hash: true,
        mime: true,
        size: true,
        bytes: true,
        storageKey: true,
      },
    });
    if (!p) throw new NotFoundException('Página não encontrada');
    const etag = `"${p.hash}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, no-cache, must-revalidate');
    res.setHeader('Content-Type', p.mime);
    res.setHeader('Content-Length', p.size ?? p.bytes?.length ?? 0);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (match === etag) {
      res.status(304).end();
      return;
    }

    const body = p.storageKey
      ? await this.store.get(p.storageKey)
      : p.bytes
        ? Buffer.from(p.bytes)
        : null;
    if (!body) {
      throw new InternalServerErrorException('Página sem conteúdo disponível.');
    }
    res.setHeader('Content-Length', p.size ?? body.length);
    res.send(body);
  }
}

@Controller('me/mangas')
@UseGuards(JwtAuthGuard)
export class MangaLibraryController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() async list(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    const rows = await this.prisma.mangaEntry.findMany({
      where: { userId: req.user.id, manga: { enabled: true } },
      include: {
        manga: true,
        progress: {
          where: { chapter: { enabled: true } },
          orderBy: { updatedAt: 'desc' },
          include: {
            chapter: {
              select: {
                number: true,
                title: true,
                _count: { select: { pages: { where: { enabled: true } } } },
              },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(({ manga, progress, ...entry }) => ({
      manga,
      ...entry,
      progress: progress.map(({ chapter, ...item }) =>
        chapter
          ? {
              ...item,
              chapter: {
                number: chapter.number,
                title: chapter.title,
                pageCount: chapter._count?.pages ?? 0,
              },
            }
          : item,
      ),
    }));
  }
  @Patch(':slug')
  @UsePipes(strict)
  async patch(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() body: EntryPatchDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!Object.keys(body).length)
      throw new BadRequestException('Atualização vazia');
    const m = await this.prisma.manga.findFirst({
      where: { slug, enabled: true },
      select: { id: true },
    });
    if (!m) throw new NotFoundException('Manga não encontrado');
    return this.prisma.mangaEntry.upsert({
      where: { userId_mangaId: { userId: req.user.id, mangaId: m.id } },
      create: {
        userId: req.user.id,
        mangaId: m.id,
        favorite: body.favorite ?? false,
        following: body.following ?? false,
      },
      update: body,
    });
  }
  @Put(':slug/progress')
  @UsePipes(strict)
  async progress(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() body: ProgressDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'private, no-store');
    const c = await this.prisma.mangaChapter.findFirst({
      where: {
        id: body.chapterId,
        enabled: true,
        manga: { slug, enabled: true },
      },
      include: {
        pages: {
          where: { enabled: true },
          select: { order: true },
          orderBy: { order: 'desc' },
          take: 1,
        },
      },
    });
    if (!c) throw new NotFoundException('Capítulo não encontrado');
    if (body.page > (c.pages[0]?.order ?? 0))
      throw new BadRequestException('Página fora do limite do capítulo');
    return this.prisma.$transaction(async (tx) => {
      await tx.mangaEntry.upsert({
        where: { userId_mangaId: { userId: req.user.id, mangaId: c.mangaId } },
        create: { userId: req.user.id, mangaId: c.mangaId },
        update: { updatedAt: new Date() },
      });
      return tx.mangaProgress.upsert({
        where: { userId_chapterId: { userId: req.user.id, chapterId: c.id } },
        create: {
          userId: req.user.id,
          mangaId: c.mangaId,
          chapterId: c.id,
          page: body.page,
          completed: body.page === c.pages[0]?.order,
        },
        update:
          body.page === c.pages[0]?.order
            ? { page: body.page, completed: true }
            : { page: body.page },
      });
    });
  }
}

@Controller('admin/mangas')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class MangaAdminController {
  constructor(
    private readonly svc: MangaService,
    private readonly prisma: PrismaService,
  ) {}
  @Get() list(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');
    return this.prisma.manga
      .findMany({
        include: {
          chapters: {
            include: {
              _count: { select: { pages: { where: { enabled: true } } } },
            },
            orderBy: [{ number: 'asc' }, { language: 'asc' }],
          },
        },
        orderBy: { updatedAt: 'desc' },
      })
      .then((mangas) =>
        mangas.map((manga) => ({
          ...manga,
          chapters: manga.chapters.map((chapter) => {
            const { _count, ...data } = chapter;
            return { ...data, pageCount: _count.pages };
          }),
        })),
      );
  }
  @Post() @Audit('CREATE', 'Manga') @UsePipes(strict) create(
    @Body() body: MangaAdminDto,
  ) {
    return this.svc.createManga(body);
  }
  @Patch(':slug') @Audit('UPDATE', 'Manga') @UsePipes(strict) async patch(
    @Param('slug') slug: string,
    @Body() body: MangaPatchDto,
  ) {
    if (!Object.keys(body).length)
      throw new BadRequestException('Atualização vazia');
    const { languages: _ignoredLanguages, ...metadata } =
      body as MangaPatchDto & { languages?: string[] };
    const normalized = {
      ...metadata,
      ...(metadata.title !== undefined ? { title: metadata.title.trim() } : {}),
      ...(metadata.synopsis !== undefined
        ? { synopsis: metadata.synopsis.trim() }
        : {}),
      ...(metadata.author !== undefined
        ? { author: metadata.author.trim() || null }
        : {}),
      ...(metadata.artist !== undefined
        ? { artist: metadata.artist.trim() || null }
        : {}),
      ...(metadata.alternativeTitles
        ? {
            alternativeTitles: [
              ...new Set(
                metadata.alternativeTitles.map((v) => v.trim()).filter(Boolean),
              ),
            ],
          }
        : {}),
      ...(metadata.genres
        ? {
            genres: [
              ...new Set(metadata.genres.map((v) => v.trim()).filter(Boolean)),
            ],
          }
        : {}),
    };
    if (!Object.keys(normalized).length)
      throw new BadRequestException('Atualização vazia');
    const { count } = await this.prisma.manga.updateMany({
      where: { slug },
      data: normalized,
    });
    if (!count) throw new NotFoundException('Manga não encontrado');
    return this.prisma.manga.findUnique({ where: { slug } });
  }
  @Patch(':slug/availability')
  @Audit('UPDATE_AVAILABILITY', 'Manga')
  @UsePipes(strict)
  async availability(
    @Param('slug') slug: string,
    @Body() body: AvailabilityDto,
  ) {
    const { count } = await this.prisma.manga.updateMany({
      where: { slug },
      data: body,
    });
    if (!count) throw new NotFoundException('Manga não encontrado');
    return this.prisma.manga.findUnique({ where: { slug } });
  }
  @Post(':slug/chapters')
  @Audit('IMPORT_CHAPTER', 'MangaChapter')
  @UseGuards(MangaUploadLengthGuard)
  @UseInterceptors(
    FilesInterceptor('pages', 100, {
      storage: memoryStorage(),
      limits: { fileSize: 4 * 1024 * 1024, files: 100 },
    }),
  )
  @UsePipes(strict)
  async import(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Body() body: ChapterImportDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (
      !files?.length ||
      files.reduce((n, f) => n + f.size, 0) > 40 * 1024 * 1024
    )
      throw new BadRequestException(
        'Páginas obrigatórias ou limite total excedido',
      );
    const { number, ...metadata } = body;
    const chapter = await this.svc.importChapter(
      slug,
      { ...metadata, number },
      files.map((f) => ({ buffer: f.buffer, mime: f.mimetype })),
    );
    return {
      ...chapter,
      pageCount: await this.prisma.mangaPage.count({
        where: { chapterId: chapter.id, enabled: true },
      }),
    };
  }
  @Patch(':slug/chapters/:id/availability')
  @Audit('UPDATE_AVAILABILITY', 'MangaChapter')
  @UsePipes(strict)
  async chapterStatus(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: AvailabilityDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Manga" WHERE slug = ${slug} FOR UPDATE`;
      const c = await tx.mangaChapter.findFirst({
        where: { id, manga: { slug } },
      });
      if (!c) throw new NotFoundException('Capítulo não encontrado');
      await tx.mangaChapter.update({ where: { id }, data: body });
      await tx.mangaPage.updateMany({
        where: { chapterId: id },
        data: { enabled: body.enabled },
      });
      await this.svc.refreshManga(tx, c.mangaId);
      return tx.mangaChapter.findUnique({ where: { id } });
    });
  }
  @Delete(':slug/chapters/:id')
  @Audit('DISABLE', 'MangaChapter')
  @HttpCode(200)
  async removeChapter(@Param('slug') slug: string, @Param('id') id: string) {
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.mangaChapter.findFirst({
        where: { id, manga: { slug } },
      });
      if (!c) throw new NotFoundException('Capítulo não encontrado');
      await tx.$queryRaw`SELECT id FROM "Manga" WHERE slug = ${slug} FOR UPDATE`;
      await tx.mangaChapter.update({ where: { id }, data: { enabled: false } });
      await tx.mangaPage.updateMany({
        where: { chapterId: id },
        data: { enabled: false },
      });
      await this.svc.refreshManga(tx, c.mangaId);
      return { id, enabled: false };
    });
  }
}
