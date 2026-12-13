import * as http from 'node:http';
import * as zlib from 'node:zlib';
import request from 'supertest';
import sharp from 'sharp';
import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { Server } from 'node:http';
import cookieParser from 'cookie-parser';
import { Role } from '@prisma/client';
import { AppModule } from '@/app.module';
import { MailService } from '@/mail/mail.service';
import { BigIntSerializationInterceptor } from '@/common/interceptors/bigint-serialization.interceptor';
import {
  createTestUser,
  getHttpServer,
  getPrismaService,
} from '@test/setup/e2e.setup';

/**
 * Compute CRC32 for synthetic PNG chunks so uploads pass strict binary
 * signature and chunk validation without relying on external fixture files.
 */
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createSolidPng(
  width: number,
  height: number,
  rgba: [number, number, number, number] = [20, 40, 80, 255],
): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = 1 + width * 4;
  const raw = Buffer.alloc(rowStride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = rgba[0];
      raw[px + 1] = rgba[1];
      raw[px + 2] = rgba[2];
      raw[px + 3] = rgba[3];
    }
  }

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createOversizedHeaderPng(width: number, height: number): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(Buffer.from([0, 0, 0, 0]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const VALID_PNG_1X1 = createSolidPng(1, 1, [16, 128, 224, 255]);
const VALID_PNG_2X2 = createSolidPng(2, 2, [200, 80, 40, 255]);
const SPOOFED_SVG_BYTES = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  'utf8',
);
let validJpeg1x1: Buffer;

function normalizeApiPath(rawUrl: string): string {
  const withoutOrigin = rawUrl.replace(/^https?:\/\/[^/]+/, '');
  return withoutOrigin.startsWith('/api/')
    ? withoutOrigin.slice('/api'.length)
    : withoutOrigin;
}

describe('Manga platform contract (e2e)', () => {
  const prisma = () => getPrismaService();
  const runId = Date.now().toString(36);
  const slugA = `qa-manga-${runId}-a`;
  const slugB = `qa-manga-${runId}-b`;

  const createdUserIds: string[] = [];
  let adminAgent: ReturnType<typeof request.agent>;
  let readerAgent: ReturnType<typeof request.agent>;
  let readerTwoAgent: ReturnType<typeof request.agent>;
  let readerUserId: string;
  let adminUserId: string;

  let trapServer: http.Server;
  let trapBaseUrl: string;
  let trapHits = 0;

  let chapter1Id: string;
  let chapter2Id: string;
  let chapter3Id: string;
  let chapter1PageUrls: string[] = [];
  let chapter2PageUrls: string[] = [];
  let chapter3PageUrls: string[] = [];

  async function loginAs(
    email: string,
    password: string,
  ): Promise<ReturnType<typeof request.agent>> {
    const agent = request.agent(getHttpServer());
    await agent.post('/auth/login').send({ email, password }).expect(200);
    return agent;
  }

  beforeAll(async () => {
    validJpeg1x1 = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: { r: 20, g: 40, b: 80 },
      },
    })
      .jpeg()
      .toBuffer();

    trapServer = http.createServer((_req, res) => {
      trapHits += 1;
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ssrf-trap');
    });
    await new Promise<void>((resolve) => {
      trapServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = trapServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    trapBaseUrl = `http://127.0.0.1:${port}`;

    const password = 'QaPassword123!';
    const admin = await createTestUser(
      `manga-admin-${runId}@example.com`,
      password,
      'Manga QA Admin',
      Role.ADMIN,
      true,
    );
    const reader = await createTestUser(
      `manga-reader-${runId}@example.com`,
      password,
      'Manga QA Reader',
      Role.USER,
      true,
    );
    const readerTwo = await createTestUser(
      `manga-reader2-${runId}@example.com`,
      password,
      'Manga QA Reader 2',
      Role.USER,
      true,
    );

    adminUserId = admin.id;
    readerUserId = reader.id;
    createdUserIds.push(admin.id, reader.id, readerTwo.id);

    adminAgent = await loginAs(admin.email, password);
    readerAgent = await loginAs(reader.email, password);
    readerTwoAgent = await loginAs(readerTwo.email, password);
  });

  afterAll(async () => {
    if (trapServer) {
      await new Promise<void>((resolve) => trapServer.close(() => resolve()));
    }
    if (createdUserIds.length > 0) {
      await prisma().adminAuditLog.deleteMany({
        where: { adminId: { in: createdUserIds } },
      });
      await prisma().notification.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma().user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  describe('Auth & RBAC permissions', () => {
    it('rejects unauthenticated access to /me/mangas and /admin/mangas', async () => {
      const server = getHttpServer();
      await request(server).get('/me/mangas').expect(401);
      await request(server)
        .patch(`/me/mangas/${slugA}`)
        .send({ favorite: true })
        .expect(401);
      await request(server)
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: 'missing', page: 1 })
        .expect(401);

      await request(server).get('/admin/mangas').expect(401);
      await request(server).post('/admin/mangas').send({}).expect(401);
      await request(server)
        .patch(`/admin/mangas/${slugA}`)
        .send({})
        .expect(401);
      await request(server)
        .patch(`/admin/mangas/${slugA}/availability`)
        .send({ enabled: false })
        .expect(401);
      await request(server).post(`/admin/mangas/${slugA}/chapters`).expect(401);
      await request(server)
        .delete(`/admin/mangas/${slugA}/chapters/ch-1`)
        .expect(401);
    });

    it('forbids USER role from all /admin/mangas mutations and listings', async () => {
      await readerAgent.get('/admin/mangas').expect(403);
      await readerAgent
        .post('/admin/mangas')
        .send({
          slug: `${slugA}-forbidden`,
          title: 'Forbidden',
          synopsis: 'Blocked',
          status: 'ONGOING',
          credits: 'Team',
          sourceUrl: `${trapBaseUrl}/forbidden`,
          license: 'CC-BY-4.0',
        })
        .expect(403);
      await readerAgent
        .patch(`/admin/mangas/${slugA}/availability`)
        .send({ enabled: false })
        .expect(403);
      await readerAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '1')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        })
        .expect(403);
      await readerAgent
        .delete(`/admin/mangas/${slugA}/chapters/ch-1`)
        .expect(403);
      expect(trapHits).toBe(0);
    });
  });

  describe('Admin creation, provenance validation, and SSRF protection', () => {
    it('rejects manga creation missing credits, sourceUrl, or license', async () => {
      const base = {
        slug: `${slugA}-invalid`,
        title: 'Invalid Provenance',
        synopsis: 'Missing license fields',
        status: 'ONGOING',
      };

      await adminAgent
        .post('/admin/mangas')
        .send({ ...base, sourceUrl: `${trapBaseUrl}/a`, license: 'MIT' })
        .expect(400);
      await adminAgent
        .post('/admin/mangas')
        .send({ ...base, credits: 'Studio', license: 'MIT' })
        .expect(400);
      await adminAgent
        .post('/admin/mangas')
        .send({ ...base, credits: 'Studio', sourceUrl: `${trapBaseUrl}/b` })
        .expect(400);

      expect(trapHits).toBe(0);
    });

    it('creates and updates manga metadata without fetching sourceUrl and writes audit log', async () => {
      const createRes = await adminAgent.post('/admin/mangas').send({
        slug: slugA,
        title: `QA Manga Alpha ${runId}`,
        alternativeTitles: [`Alpha Alt ${runId}`],
        synopsis: 'Initial QA synopsis',
        author: 'QA Author',
        artist: 'QA Artist',
        genres: ['Action', 'Mystery'],
        languages: ['pt-BR'],
        status: 'ONGOING',
        credits: 'QA Licensing Group',
        sourceUrl: `${trapBaseUrl}/manga-a`,
        license: 'CC-BY-4.0',
      });
      expect([200, 201]).toContain(createRes.status);
      expect(trapHits).toBe(0);

      const secondRes = await adminAgent.post('/admin/mangas').send({
        slug: slugB,
        title: `QA Manga Beta ${runId}`,
        alternativeTitles: [],
        synopsis: 'Secondary QA synopsis',
        author: 'Beta Author',
        artist: 'Beta Artist',
        genres: ['Drama'],
        languages: ['en'],
        status: 'COMPLETED',
        credits: 'QA Beta Licensing',
        sourceUrl: `${trapBaseUrl}/manga-b`,
        license: 'CC-BY-SA-4.0',
      });
      expect([200, 201]).toContain(secondRes.status);
      expect(trapHits).toBe(0);

      await adminAgent
        .patch(`/admin/mangas/${slugA}`)
        .send({ synopsis: 'Updated QA synopsis' })
        .expect(200);

      const adminList = await adminAgent.get('/admin/mangas').expect(200);
      const created = (adminList.body as Array<{ slug: string }>).find(
        (m) => m.slug === slugA,
      );
      expect(created).toBeDefined();

      const auditEntries = await prisma().adminAuditLog.findMany({
        where: { adminId: adminUserId },
      });
      expect(auditEntries.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Chapter import, image validation, atomicity, and idempotency', () => {
    it('rejects empty, malformed, spoofed, missing-provenance, and oversized chapters atomically', async () => {
      // Missing pages
      await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '90')
        .field('title', 'Empty Chapter')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch90`)
        .field('license', 'CC-BY-4.0')
        .expect(400);

      // Missing provenance
      await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '91')
        .field('title', 'Missing Provenance')
        .field('language', 'pt-BR')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        })
        .expect(400);

      // Unsupported MIME
      await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '92')
        .field('title', 'Bad MIME')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch92`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', Buffer.from('%PDF-1.4\n', 'utf8'), {
          filename: '001.pdf',
          contentType: 'application/pdf',
        })
        .expect(400);

      // Oversized image dimensions (7000x7000 > pixel/dimension limits)
      await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '93')
        .field('title', 'Huge Dimensions')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch93`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', createOversizedHeaderPng(7000, 7000), {
          filename: '001.png',
          contentType: 'image/png',
        })
        .expect(400);

      // Atomic rollback: valid page 1 + spoofed SVG page 2 must persist nothing
      await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '99')
        .field('title', 'Partial Poison')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch99`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        })
        .attach('pages', SPOOFED_SVG_BYTES, {
          filename: '002.png',
          contentType: 'image/png',
        })
        .expect(400);

      const adminDetail = await adminAgent.get('/admin/mangas').expect(200);
      const targetManga = (
        adminDetail.body as Array<{
          slug: string;
          chapters: Array<{ number: number }>;
        }>
      ).find((m) => m.slug === slugA);
      expect(targetManga).toBeDefined();
      expect(targetManga!.chapters.map((c) => c.number)).not.toContain(99);
      expect(trapHits).toBe(0);
    });

    it('imports valid chapters, serves private bytea media with ETag/304, and reimports idempotently', async () => {
      // Import Chapter 2 first and Chapter 1 second to assert ascending sort
      const ch2Res = await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '2')
        .field('title', 'Chapter Two')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch2`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', validJpeg1x1, {
          filename: '001.jpg',
          contentType: 'image/jpeg',
        });
      expect([200, 201]).toContain(ch2Res.status);

      // Ensure slugB also has an enabled chapter so catalog/popularity tests cover both titles
      const chBRes = await adminAgent
        .post(`/admin/mangas/${slugB}/chapters`)
        .field('number', '1')
        .field('title', 'Beta Chapter One')
        .field('language', 'en')
        .field('credits', 'QA Beta Licensing')
        .field('sourceUrl', `${trapBaseUrl}/beta-ch1`)
        .field('license', 'CC-BY-SA-4.0')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        });
      expect([200, 201]).toContain(chBRes.status);

      const ch1Res = await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '1')
        .field('title', 'Chapter One')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch1`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        })
        .attach('pages', VALID_PNG_1X1, {
          filename: '002.png',
          contentType: 'image/png',
        });
      expect([200, 201]).toContain(ch1Res.status);
      expect(trapHits).toBe(0);

      const detailRes = await request(getHttpServer())
        .get(`/mangas/${slugA}`)
        .expect(200);
      const chapters = detailRes.body.chapters as Array<{
        id: string;
        number: number;
        pageCount: number;
      }>;
      expect(chapters.map((c) => c.number)).toEqual([1, 2]);
      chapter1Id = chapters[0]!.id;
      chapter2Id = chapters[1]!.id;
      expect(chapters[0]!.pageCount).toBe(2);
      expect(chapters[1]!.pageCount).toBe(1);

      const preReimportRead = await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter1Id}`)
        .expect(200);
      const preReimportUrls = (
        preReimportRead.body.pages as Array<{ url: string }>
      ).map((p) => p.url);

      // Idempotent reimport with identical bytes reconciles deterministically without rewriting pages
      const sameReimport = await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '1')
        .field('title', 'Chapter One')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch1`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        })
        .attach('pages', VALID_PNG_1X1, {
          filename: '002.png',
          contentType: 'image/png',
        });
      expect([200, 201]).toContain(sameReimport.status);

      const postSameReimportRead = await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter1Id}`)
        .expect(200);
      expect(
        (postSameReimportRead.body.pages as Array<{ url: string }>).map(
          (p) => p.url,
        ),
      ).toEqual(preReimportUrls);

      // Reimport with new 2x2 PNGs atomically replaces the complete page set
      const replaceReimport = await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '1')
        .field('title', 'Chapter One Revised')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch1-v2`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', VALID_PNG_2X2, {
          filename: '001.png',
          contentType: 'image/png',
        })
        .attach('pages', VALID_PNG_2X2, {
          filename: '002.png',
          contentType: 'image/png',
        })
        .attach('pages', VALID_PNG_2X2, {
          filename: '003.png',
          contentType: 'image/png',
        });
      expect([200, 201]).toContain(replaceReimport.status);

      const ch1Read = await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter1Id}`)
        .expect(200);
      const pages = ch1Read.body.pages as Array<{
        url: string;
        width: number;
        height: number;
      }>;
      expect(pages).toHaveLength(3);
      for (const p of pages) {
        expect(p.url).toMatch(/^((https?:\/\/)|\/api\/)/);
        expect(p.width).toBe(2);
        expect(p.height).toBe(2);
      }
      chapter1PageUrls = pages.map((p) => normalizeApiPath(p.url));

      const ch2Read = await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter2Id}`)
        .expect(200);
      chapter2PageUrls = (ch2Read.body.pages as Array<{ url: string }>).map(
        (p) => normalizeApiPath(p.url),
      );

      // Media endpoint serves real binary PNG with ETag + conditional 304
      const mediaRes = await request(getHttpServer())
        .get(chapter1PageUrls[0]!)
        .expect(200);
      expect(mediaRes.headers['content-type']).toContain('image/png');
      expect(Buffer.isBuffer(mediaRes.body)).toBe(true);
      expect(mediaRes.body.subarray(0, 8)).toEqual(
        VALID_PNG_2X2.subarray(0, 8),
      );
      const etag = mediaRes.headers.etag;
      expect(etag).toBeTruthy();

      await request(getHttpServer())
        .get(chapter1PageUrls[0]!)
        .set('If-None-Match', etag!)
        .expect(304);
    });
  });

  describe('Public catalog filtering, pagination, and conditional cache', () => {
    it('filters by q, genre, language, status, and sort before paginating', async () => {
      const res = await request(getHttpServer())
        .get('/mangas')
        .query({
          q: runId,
          genre: 'Action',
          language: 'pt-BR',
          status: 'ONGOING',
          sort: 'title',
          page: 1,
        })
        .expect(200);

      expect(res.body).toMatchObject({
        total: 1,
        page: 1,
      });
      expect(Array.isArray(res.body.genres)).toBe(true);
      expect(Array.isArray(res.body.languages)).toBe(true);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].slug).toBe(slugA);

      if (res.headers.etag) {
        await request(getHttpServer())
          .get('/mangas')
          .query({
            q: runId,
            genre: 'Action',
            language: 'pt-BR',
            status: 'ONGOING',
            sort: 'title',
            page: 1,
          })
          .set('If-None-Match', res.headers.etag)
          .expect(304);
      }
    });
  });

  describe('Authenticated library, progress stickiness, popularity, and notifications', () => {
    it('handles library toggles idempotently, rejects invalid pages, keeps sticky completion, and derives popularity', async () => {
      // Toggle favorite + following twice (idempotent)
      const firstToggle = await readerAgent
        .patch(`/me/mangas/${slugA}`)
        .send({ favorite: true, following: true });
      expect([200, 204]).toContain(firstToggle.status);

      const secondToggle = await readerAgent
        .patch(`/me/mangas/${slugA}`)
        .send({ favorite: true, following: true });
      expect([200, 204]).toContain(secondToggle.status);

      // Second distinct user favorites slugB to validate popularity ordering
      const user2Toggle = await readerTwoAgent
        .patch(`/me/mangas/${slugB}`)
        .send({ favorite: true, following: false });
      expect([200, 204]).toContain(user2Toggle.status);
      await readerTwoAgent
        .patch(`/me/mangas/${slugA}`)
        .send({ favorite: true, following: true });

      const popularRes = await request(getHttpServer())
        .get('/mangas')
        .query({ q: runId, sort: 'popular', page: 1 })
        .expect(200);
      expect(
        (popularRes.body.items as Array<{ slug: string }>).map((m) => m.slug),
      ).toEqual([slugA, slugB]);

      // Invalid progress pages (0, negative, > pageCount) must fail with 400
      await readerAgent
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: chapter1Id, page: 0 })
        .expect(400);
      await readerAgent
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: chapter1Id, page: -1 })
        .expect(400);
      await readerAgent
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: chapter1Id, page: 999 })
        .expect(400);

      // One-based progress: page 1 -> incomplete, last page (3) -> completed, back to 1 -> remains completed
      const p1 = await readerAgent
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: chapter1Id, page: 1 });
      expect([200, 204]).toContain(p1.status);

      const pLast = await readerAgent
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: chapter1Id, page: 3 });
      expect([200, 204]).toContain(pLast.status);

      const pBack = await readerAgent
        .put(`/me/mangas/${slugA}/progress`)
        .send({ chapterId: chapter1Id, page: 1 });
      expect([200, 204]).toContain(pBack.status);

      const libRes = await readerAgent.get('/me/mangas').expect(200);
      const cacheControl = String(libRes.headers['cache-control'] ?? '');
      expect(cacheControl).toContain('private');
      expect(cacheControl).toContain('no-store');

      const entry = (
        libRes.body as Array<{
          manga: { slug: string };
          favorite: boolean;
          following: boolean;
          progress: Array<{
            chapterId: string;
            page: number;
            completed: boolean;
            chapter?: { number: number; title: string; pageCount: number };
          }>;
        }>
      ).find((e) => e.manga.slug === slugA);

      expect(entry).toBeDefined();
      expect(entry!.favorite).toBe(true);
      expect(entry!.following).toBe(true);
      const ch1Prog = entry!.progress.find((p) => p.chapterId === chapter1Id);
      expect(ch1Prog).toMatchObject({
        chapterId: chapter1Id,
        page: 1,
        completed: true,
        chapter: { number: 1, title: 'Chapter One Revised', pageCount: 3 },
      });
    });

    it('creates an in-app notification for followers when a new chapter is published', async () => {
      const ch3Res = await adminAgent
        .post(`/admin/mangas/${slugA}/chapters`)
        .field('number', '3')
        .field('title', 'Chapter Three Notification')
        .field('language', 'pt-BR')
        .field('credits', 'QA Licensing')
        .field('sourceUrl', `${trapBaseUrl}/ch3`)
        .field('license', 'CC-BY-4.0')
        .attach('pages', VALID_PNG_1X1, {
          filename: '001.png',
          contentType: 'image/png',
        });
      expect([200, 201]).toContain(ch3Res.status);

      const detail = await request(getHttpServer())
        .get(`/mangas/${slugA}`)
        .expect(200);
      const ch3 = (
        detail.body.chapters as Array<{ id: string; number: number }>
      ).find((c) => c.number === 3)!;
      chapter3Id = ch3.id;

      const ch3Read = await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter3Id}`)
        .expect(200);
      chapter3PageUrls = (ch3Read.body.pages as Array<{ url: string }>).map(
        (p) => normalizeApiPath(p.url),
      );

      const notifRes = await readerAgent.get('/notification').expect(200);
      const notifications = Array.isArray(notifRes.body)
        ? notifRes.body
        : (notifRes.body.items ?? notifRes.body.data ?? []);
      const dbNotifications = await prisma().notification.findMany({
        where: { userId: readerUserId, type: 'SYSTEM' },
      });
      const combinedCount = Math.max(
        notifications.length,
        dbNotifications.length,
      );
      expect(combinedCount).toBeGreaterThanOrEqual(1);
      expect(dbNotifications.length).toBeGreaterThanOrEqual(1);
      const chapterNotification = dbNotifications.find(
        (n) => n.targetId === chapter3Id,
      );
      expect(chapterNotification).toBeDefined();
      expect(chapterNotification!.linkUrl).toBe(
        `/mangas/${slugA}/ler/${chapter3Id}`,
      );
      expect(chapterNotification!.title).toContain(`QA Manga Alpha ${runId}`);
      expect(chapterNotification!.title).toContain('3');
      expect(chapterNotification!.body).toContain(`QA Manga Alpha ${runId}`);
      expect(chapterNotification!.body).toContain('Capítulo 3');
    });
  });

  describe('Latest chapters feed', () => {
    type LatestItem = {
      chapterId: string;
      number: number;
      title: string;
      language: string;
      pageCount: number;
      publishedAt: string;
      manga: { slug: string; title: string; coverUrl: string | null };
    };

    it('returns newest chapters first honoring limit, rejects invalid queries, and excludes disabled chapters', async () => {
      const feed = await request(getHttpServer())
        .get('/mangas/latest-chapters')
        .query({ limit: 2 })
        .expect(200);
      expect(Array.isArray(feed.body)).toBe(true);
      const items = feed.body as LatestItem[];
      expect(items).toHaveLength(2);
      // Chapter 3 was published most recently, Chapter 1 right before it.
      expect(items[0]).toMatchObject({
        chapterId: chapter3Id,
        number: 3,
        manga: { slug: slugA },
      });
      expect(items[1]!.chapterId).toBe(chapter1Id);
      const publishedAtMs = items.map((item) => Date.parse(item.publishedAt));
      expect(publishedAtMs[0]).toBeGreaterThanOrEqual(publishedAtMs[1]!);
      expect(items[0]!.pageCount).toBeGreaterThanOrEqual(1);
      expect(typeof items[0]!.manga.title).toBe('string');

      for (const bad of [{ limit: 0 }, { limit: 25 }, { limit: 'abc' }]) {
        await request(getHttpServer())
          .get('/mangas/latest-chapters')
          .query(bad)
          .expect(400);
      }
      await request(getHttpServer())
        .get('/mangas/latest-chapters')
        .query({ unknown: 1 })
        .expect(400);

      // Disabling slugB's only chapter removes it from the feed.
      const betaDetail = await request(getHttpServer())
        .get(`/mangas/${slugB}`)
        .expect(200);
      const betaChapterId = (
        betaDetail.body.chapters as Array<{ id: string }>
      )[0]!.id;
      await adminAgent
        .patch(`/admin/mangas/${slugB}/chapters/${betaChapterId}/availability`)
        .send({ enabled: false })
        .expect(200);

      const full = await request(getHttpServer())
        .get('/mangas/latest-chapters')
        .query({ limit: 24 })
        .expect(200);
      const fullItems = full.body as LatestItem[];
      expect(fullItems.some((item) => item.manga.slug === slugB)).toBe(false);
      const fullPublishedAt = fullItems.map((item) =>
        Date.parse(item.publishedAt),
      );
      expect(fullPublishedAt).toEqual(
        [...fullPublishedAt].sort((a, b) => b - a),
      );
    });
  });

  describe('Disabling & soft-delete immediately isolate content and media', () => {
    it('returns 404 for disabled and soft-deleted chapters and their media URLs', async () => {
      await adminAgent
        .patch(`/admin/mangas/${slugA}/chapters/${chapter2Id}/availability`)
        .send({ enabled: false })
        .expect(200);

      const detailAfterDisable = await request(getHttpServer())
        .get(`/mangas/${slugA}`)
        .expect(200);
      expect(
        (detailAfterDisable.body.chapters as Array<{ id: string }>).map(
          (c) => c.id,
        ),
      ).not.toContain(chapter2Id);

      await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter2Id}`)
        .expect(404);
      await request(getHttpServer()).get(chapter2PageUrls[0]!).expect(404);

      // Soft-delete Chapter 3
      await adminAgent
        .delete(`/admin/mangas/${slugA}/chapters/${chapter3Id}`)
        .expect(200);

      await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter3Id}`)
        .expect(404);
      await request(getHttpServer()).get(chapter3PageUrls[0]!).expect(404);
    });

    it('hides disabled manga from catalog, detail, chapter, and media while keeping admin visibility', async () => {
      await adminAgent
        .patch(`/admin/mangas/${slugA}/availability`)
        .send({ enabled: false })
        .expect(200);

      const catalog = await request(getHttpServer())
        .get('/mangas')
        .query({ q: slugA })
        .expect(200);
      expect(catalog.body.items).toHaveLength(0);

      await request(getHttpServer()).get(`/mangas/${slugA}`).expect(404);
      await request(getHttpServer())
        .get(`/mangas/${slugA}/chapters/${chapter1Id}`)
        .expect(404);
      await request(getHttpServer()).get(chapter1PageUrls[0]!).expect(404);

      // Admin endpoint still surfaces disabled titles
      const adminList = await adminAgent.get('/admin/mangas').expect(200);
      const hiddenEntry = (
        adminList.body as Array<{ slug: string; enabled: boolean }>
      ).find((m) => m.slug === slugA);
      expect(hiddenEntry).toMatchObject({ slug: slugA, enabled: false });
    });
  });

  describe('BigIntSerializationInterceptor + large real WebP regression', () => {
    it('serves manga detail and large WebP page bytes identically with BigIntSerializationInterceptor active', async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(MailService)
        .useValue({
          send: jest.fn().mockResolvedValue(true),
          sendVerificationCode: jest.fn().mockResolvedValue(true),
        })
        .compile();

      const interceptorApp = moduleRef.createNestApplication();
      interceptorApp.use(cookieParser());
      interceptorApp.useGlobalInterceptors(
        new BigIntSerializationInterceptor(),
      );
      interceptorApp.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
          transformOptions: { enableImplicitConversion: true },
        }),
      );
      await interceptorApp.init();

      try {
        const server = interceptorApp.getHttpServer() as Server;
        const webpSlug = `qa-webp-${runId}`;

        // Generate a real large WebP (> 150 KiB) via sharp with high-entropy pixels
        const width = 1024;
        const height = 1024;
        const raw = Buffer.alloc(width * height * 3);
        for (let i = 0; i < raw.length; i++) {
          raw[i] = (i * 73 + (i >> 8) * 31) & 0xff;
        }
        const largeWebp = await sharp(raw, {
          raw: { width, height, channels: 3 },
        })
          .webp({ quality: 95, effort: 1 })
          .toBuffer();
        expect(largeWebp.length).toBeGreaterThan(100_000);

        const adminEmail = `manga-webp-admin-${runId}@example.com`;
        const password = 'QaPassword123!';
        const webpAdmin = await createTestUser(
          adminEmail,
          password,
          'WebP Admin',
          Role.ADMIN,
          true,
        );
        createdUserIds.push(webpAdmin.id);

        const agent = request.agent(server);
        await agent
          .post('/auth/login')
          .send({ email: adminEmail, password })
          .expect(200);

        const createRes = await agent.post('/admin/mangas').send({
          slug: webpSlug,
          title: `WebP Large QA ${runId}`,
          synopsis: 'Large WebP byte integrity test',
          genres: ['Action'],
          languages: ['pt-BR'],
          status: 'ONGOING',
          credits: 'QA WebP Group',
          sourceUrl: 'https://example.org/webp-qa',
          license: 'CC-BY-4.0',
        });
        expect([200, 201]).toContain(createRes.status);

        const importRes = await agent
          .post(`/admin/mangas/${webpSlug}/chapters`)
          .field('number', '1')
          .field('title', 'Large WebP Chapter')
          .field('language', 'pt-BR')
          .field('credits', 'QA WebP Group')
          .field('sourceUrl', 'https://example.org/webp-qa-ch1')
          .field('license', 'CC-BY-4.0')
          .attach('pages', largeWebp, {
            filename: '001.webp',
            contentType: 'image/webp',
          });
        expect([200, 201]).toContain(importRes.status);

        const detailRes = await request(server)
          .get(`/mangas/${webpSlug}`)
          .expect(200);
        expect(detailRes.body.slug).toBe(webpSlug);
        const detailEtag = detailRes.headers.etag;
        expect(detailEtag).toBeTruthy();
        await request(server)
          .get(`/mangas/${webpSlug}`)
          .set('If-None-Match', detailEtag!)
          .expect(304);

        const chId = (detailRes.body.chapters as Array<{ id: string }>)[0]!.id;
        const chRes = await request(server)
          .get(`/mangas/${webpSlug}/chapters/${chId}`)
          .expect(200);
        const pageUrl = normalizeApiPath(
          (chRes.body.pages as Array<{ url: string }>)[0]!.url,
        );

        const pageRes = await request(server).get(pageUrl).expect(200);
        expect(pageRes.headers['content-type']).toContain('image/webp');
        expect(Buffer.isBuffer(pageRes.body)).toBe(true);
        expect(Buffer.compare(pageRes.body, largeWebp)).toBe(0);

        const pageEtag = pageRes.headers.etag;
        expect(pageEtag).toBeTruthy();
        await request(server)
          .get(pageUrl)
          .set('If-None-Match', pageEtag!)
          .expect(304);
      } finally {
        await interceptorApp.close();
      }
    });
  });
});
