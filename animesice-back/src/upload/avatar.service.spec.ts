import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';
import { AvatarService } from '@/upload/avatar.service';
import type { PrismaService } from '@/prisma/prisma.service';

async function makeAnimatedBuffer(
  format: 'webp' | 'gif',
  width: number,
  height: number,
  frameCount = 2,
): Promise<Buffer> {
  const f1 = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 255, g: 0, b: 0, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  const f2 = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 255, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  const frames = Array.from({ length: frameCount }, (_, i) =>
    i % 2 === 0 ? f1 : f2,
  );
  const pipeline = sharp(frames, { join: { animated: true } });
  return format === 'gif'
    ? pipeline.gif().toBuffer()
    : pipeline.webp().toBuffer();
}

describe('AvatarService', () => {
  function build(rows: unknown[], vipExpiresAt: Date | null = null) {
    const prisma = {
      $executeRaw: jest.fn(async () => 1),
      $queryRaw: jest.fn(async () => rows),
      user: {
        findUnique: jest.fn(async () =>
          vipExpiresAt !== null ? { vipExpiresAt } : null,
        ),
      },
    };
    return {
      svc: new AvatarService(prisma as unknown as PrismaService),
      prisma,
    };
  }

  describe('save', () => {
    it('grava o avatar e devolve o path público', async () => {
      const { svc, prisma } = build([]);
      const buffer = Buffer.from('fake');

      const path = await svc.save('u1', buffer, 'image/png');

      expect(path).toBe('/avatars/u1');
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });
  });

  describe('get', () => {
    it('retorna a linha encontrada sem consultar VIP para JPEG/PNG', async () => {
      const row = { data: Buffer.from('x'), contentType: 'image/jpeg' };
      const { svc, prisma } = build([row]);

      await expect(svc.get('u1')).resolves.toBe(row);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('retorna null quando não há avatar para o usuário', async () => {
      const { svc } = build([]);

      await expect(svc.get('u1')).resolves.toBeNull();
    });

    it('preserva animação de avatar WebP quando VIP está ativo', async () => {
      const animated = await makeAnimatedBuffer('webp', 64, 64, 2);
      const row = { data: animated, contentType: 'image/webp' };
      const { svc } = build([row], new Date(Date.now() + 86_400_000));

      const result = await svc.get('u1');
      expect(result).toBe(row);
    });

    it('congela avatar WebP no primeiro frame estático quando VIP expirou sem alterar o banco', async () => {
      const animated = await makeAnimatedBuffer('webp', 64, 64, 2);
      const row = { data: animated, contentType: 'image/webp' };
      const { svc, prisma } = build([row], new Date(Date.now() - 10_000));

      const result = await svc.get('u1');
      expect(result).not.toBeNull();
      expect(result?.contentType).toBe('image/webp');
      const meta = await sharp(result!.data, { animated: true }).metadata();
      expect(meta.pages ?? 1).toBe(1);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('getProfileCover', () => {
    it('congela capa GIF no primeiro frame WebP estático quando VIP expirou', async () => {
      const animated = await makeAnimatedBuffer('gif', 120, 40, 2);
      const row = { data: animated, contentType: 'image/gif' };
      const { svc } = build([row], null);

      const result = await svc.getProfileCover('u1');
      expect(result).not.toBeNull();
      expect(result?.contentType).toBe('image/webp');
      const meta = await sharp(result!.data, { animated: true }).metadata();
      expect(meta.pages ?? 1).toBe(1);
    });

    it('mantém capa animada quando VIP está ativo', async () => {
      const animated = await makeAnimatedBuffer('webp', 120, 40, 2);
      const row = { data: animated, contentType: 'image/webp' };
      const { svc } = build([row], new Date(Date.now() + 86_400_000));

      await expect(svc.getProfileCover('u1')).resolves.toBe(row);
    });
  });

  describe('processVipAnimatedMedia', () => {
    it('recodifica GIF animado dentro dos limites para WebP animado redimensionado', async () => {
      const gif = await makeAnimatedBuffer('gif', 400, 300, 2);
      const { svc } = build([]);

      const result = await svc.processVipAnimatedMedia(gif, 256, 256);

      expect(result.contentType).toBe('image/webp');
      const meta = await sharp(result.buffer, { animated: true }).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(256);
      expect(meta.pageHeight).toBe(192);
      expect(meta.pages).toBe(2);
    });

    it('recodifica WebP animado para capa sem ampliar imagem menor que 1200x400', async () => {
      const webp = await makeAnimatedBuffer('webp', 320, 120, 2);
      const { svc } = build([]);

      const result = await svc.processVipAnimatedMedia(webp, 1200, 400);

      expect(result.contentType).toBe('image/webp');
      const meta = await sharp(result.buffer, { animated: true }).metadata();
      expect(meta.width).toBe(320);
      expect(meta.pageHeight).toBe(120);
      expect(meta.pages).toBe(2);
    });

    it('rejeita PNG disfarçado de GIF/WebP', async () => {
      const png = await sharp({
        create: {
          width: 32,
          height: 32,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      const { svc } = build([]);

      await expect(svc.processVipAnimatedMedia(png, 256, 256)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejeita imagem animada com mais de 120 frames', async () => {
      const tooManyFrames = await makeAnimatedBuffer('webp', 8, 8, 121);
      const { svc } = build([]);

      await expect(
        svc.processVipAnimatedMedia(tooManyFrames, 256, 256),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejeita buffer corrompido', async () => {
      const { svc } = build([]);

      await expect(
        svc.processVipAnimatedMedia(Buffer.from('not-an-image'), 256, 256),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('processStaticMedia', () => {
    it('recodifica JPEG estático e retorna image/jpeg', async () => {
      const jpeg = await sharp({
        create: {
          width: 32,
          height: 32,
          channels: 3,
          background: { r: 20, g: 120, b: 220 },
        },
      })
        .jpeg()
        .toBuffer();
      const { svc } = build([]);

      const result = await svc.processStaticMedia(jpeg, 1024 * 1024);
      expect(result.contentType).toBe('image/jpeg');
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe('jpeg');
      expect(meta.width).toBe(32);
    });

    it('recodifica PNG estático e retorna image/png', async () => {
      const png = await sharp({
        create: {
          width: 24,
          height: 24,
          channels: 4,
          background: { r: 10, g: 200, b: 100, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      const { svc } = build([]);

      const result = await svc.processStaticMedia(png, 1024 * 1024);
      expect(result.contentType).toBe('image/png');
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe('png');
    });

    it('rejeita formato não suportado (WebP) e buffer corrompido com BadRequestException', async () => {
      const webp = await sharp({
        create: {
          width: 16,
          height: 16,
          channels: 3,
          background: { r: 0, g: 0, b: 0 },
        },
      })
        .webp()
        .toBuffer();
      const { svc } = build([]);

      await expect(svc.processStaticMedia(webp, 1024 * 1024)).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        svc.processStaticMedia(Buffer.from([0xff, 0xd8, 0xff, 0xd9]), 1024),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança PayloadTooLargeException quando a imagem recodificada excede maxBytes', async () => {
      const png = await sharp({
        create: {
          width: 64,
          height: 64,
          channels: 4,
          background: { r: 100, g: 50, b: 200, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      const { svc } = build([]);

      await expect(svc.processStaticMedia(png, 10)).rejects.toThrow(
        PayloadTooLargeException,
      );
    });
  });
});
