import {
  BadRequestException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import sharp from 'sharp';
import { PrismaService } from '@/prisma/prisma.service';
import { isUserPaidVipActive } from '@/vip/vip.entitlement';

export const ALLOWED_IMAGE_MIMETYPES = ['image/jpeg', 'image/png'];
export const ALLOWED_VIP_ANIMATED_MIMETYPES = ['image/gif', 'image/webp'];
export const MAX_AVATAR_BYTES = 1024 * 1024;
export const MAX_PROFILE_COVER_BYTES = 1024 * 1024;
export const MAX_VIP_ANIMATED_BYTES = 2 * 1024 * 1024;

const MAX_VIP_ANIMATED_FRAMES = 120;
const MAX_VIP_INPUT_PIXELS = 16_000_000;
const INVALID_ANIMATED_MEDIA_MESSAGE =
  'Imagem animada inválida ou excede o limite de frames/dimensões.';

@Injectable()
export class AvatarService {
  constructor(private readonly prisma: PrismaService) {}

  isPaidVip(userId: string): Promise<boolean> {
    return isUserPaidVipActive(this.prisma, userId);
  }

  /**
   * Valida, sanitiza e recodifica JPEG/PNG estático com Sharp: verifica magic
   * bytes reais, limita pixels, remove metadados (EXIF/ICC) e define o MIME a
   * partir da saída recodificada.
   */
  async processStaticMedia(
    buffer: Buffer,
    maxBytes: number,
  ): Promise<{ buffer: Buffer; contentType: 'image/jpeg' | 'image/png' }> {
    const inputOptions = {
      animated: false,
      limitInputPixels: MAX_VIP_INPUT_PIXELS,
      failOn: 'error' as const,
    };

    try {
      const metadata = await sharp(buffer, inputOptions).metadata();
      const validFormat =
        metadata.format === 'jpeg' || metadata.format === 'png';
      const validDimensions =
        typeof metadata.width === 'number' &&
        metadata.width > 0 &&
        typeof metadata.height === 'number' &&
        metadata.height > 0;
      if (!validFormat || !validDimensions) {
        throw new BadRequestException(
          'Arquivo de imagem inválido. Aceitos: JPG, PNG.',
        );
      }

      const pipeline = sharp(buffer, inputOptions).rotate();
      let output: Buffer;
      if (metadata.format === 'png') {
        output = await pipeline.png({ compressionLevel: 9 }).toBuffer();
      } else {
        output = await pipeline
          .clone()
          .jpeg({ quality: 88, mozjpeg: true })
          .toBuffer();
        for (const fallbackQuality of [80, 70]) {
          if (output.byteLength <= maxBytes) break;
          output = await pipeline
            .clone()
            .jpeg({ quality: fallbackQuality, mozjpeg: true })
            .toBuffer();
        }
      }

      if (output.byteLength > maxBytes) {
        throw new PayloadTooLargeException(
          'Imagem excede o tamanho máximo permitido.',
        );
      }

      return {
        buffer: output,
        contentType: metadata.format === 'png' ? 'image/png' : 'image/jpeg',
      };
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof PayloadTooLargeException
      ) {
        throw error;
      }
      throw new BadRequestException(
        'Arquivo de imagem inválido. Aceitos: JPG, PNG.',
      );
    }
  }

  /**
   * Valida, sanitiza e recodifica GIF/WebP animado de assinante VIP para WebP
   * animado dentro das dimensões e limite de bytes permitidos.
   */
  async processVipAnimatedMedia(
    buffer: Buffer,
    maxWidth: number,
    maxHeight: number,
  ): Promise<{ buffer: Buffer; contentType: 'image/webp' }> {
    const inputOptions = {
      animated: true,
      limitInputPixels: MAX_VIP_INPUT_PIXELS,
      failOn: 'error' as const,
    };

    try {
      const metadata = await sharp(buffer, inputOptions).metadata();
      const pages = metadata.pages ?? 1;
      const validFormat =
        metadata.format === 'gif' || metadata.format === 'webp';
      const validDimensions =
        typeof metadata.width === 'number' &&
        metadata.width > 0 &&
        typeof metadata.height === 'number' &&
        metadata.height > 0;

      if (
        !validFormat ||
        !validDimensions ||
        pages < 1 ||
        pages > MAX_VIP_ANIMATED_FRAMES
      ) {
        throw new BadRequestException(INVALID_ANIMATED_MEDIA_MESSAGE);
      }

      const output = await sharp(buffer, inputOptions)
        .resize(maxWidth, maxHeight, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 80, effort: 3 })
        .toBuffer();

      if (output.byteLength > MAX_VIP_ANIMATED_BYTES) {
        throw new BadRequestException(INVALID_ANIMATED_MEDIA_MESSAGE);
      }

      return { buffer: output, contentType: 'image/webp' };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(INVALID_ANIMATED_MEDIA_MESSAGE);
    }
  }

  /**
   * Pausa animação ao servir quando o VIP expirou: converte apenas a resposta
   * para o primeiro frame estático sem apagar os bytes originais do banco.
   */
  private async pauseAnimatedIfVipExpired(
    userId: string,
    row: { data: Buffer; contentType: string } | null,
  ): Promise<{ data: Buffer; contentType: string } | null> {
    if (!row) {
      return null;
    }
    const mime = row.contentType?.toLowerCase();
    if (mime !== 'image/webp' && mime !== 'image/gif') {
      return row;
    }
    const vipActive = await isUserPaidVipActive(this.prisma, userId);
    if (vipActive) {
      return row;
    }
    const data = await sharp(row.data, { animated: false })
      .webp({ quality: 85 })
      .toBuffer();
    return { data, contentType: 'image/webp' };
  }

  async save(
    userId: string,
    buffer: Buffer,
    mimetype: string,
  ): Promise<string> {
    await this.prisma.$executeRaw`
      INSERT INTO "AvatarFile" ("userId", "data", "contentType", "updatedAt")
      VALUES (${userId}, ${buffer}, ${mimetype}, CURRENT_TIMESTAMP)
      ON CONFLICT ("userId") DO UPDATE SET
        "data" = EXCLUDED."data",
        "contentType" = EXCLUDED."contentType",
        "updatedAt" = CURRENT_TIMESTAMP
    `;
    return `/avatars/${userId}`;
  }

  async get(
    userId: string,
  ): Promise<{ data: Buffer; contentType: string } | null> {
    const rows = await this.prisma.$queryRaw<
      unknown[]
    >`SELECT "data", "contentType" FROM "AvatarFile" WHERE "userId" = ${userId} LIMIT 1`;
    const row = (rows[0] as { data: Buffer; contentType: string }) ?? null;
    return this.pauseAnimatedIfVipExpired(userId, row);
  }

  async saveProfileCover(userId: string, buffer: Buffer, mimetype: string) {
    await this.prisma.$executeRaw`
      INSERT INTO "ProfileCoverFile" ("userId", "data", "contentType", "updatedAt")
      VALUES (${userId}, ${buffer}, ${mimetype}, CURRENT_TIMESTAMP)
      ON CONFLICT ("userId") DO UPDATE SET
        "data" = EXCLUDED."data",
        "contentType" = EXCLUDED."contentType",
        "updatedAt" = CURRENT_TIMESTAMP
    `;
  }

  async getProfileCover(userId: string) {
    const rows = await this.prisma.$queryRaw<unknown[]>`
      SELECT "data", "contentType" FROM "ProfileCoverFile"
      WHERE "userId" = ${userId} LIMIT 1
    `;
    const row = (rows[0] as { data: Buffer; contentType: string }) ?? null;
    return this.pauseAnimatedIfVipExpired(userId, row);
  }

  async deleteProfileCover(userId: string) {
    await this.prisma.$executeRaw`
      DELETE FROM "ProfileCoverFile" WHERE "userId" = ${userId}
    `;
  }
}
