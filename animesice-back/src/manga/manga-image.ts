import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

const MIME_FORMATS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_DIMENSION = 6000;
const MAX_PIXELS = 24_000_000;

export async function validateImage(
  buffer: Buffer,
  mime: string,
): Promise<{ width: number; height: number }> {
  const expectedFormat = MIME_FORMATS[mime.toLowerCase()];
  if (!expectedFormat || buffer.length === 0) {
    throw new BadRequestException('Formato de imagem inválido.');
  }

  try {
    const image = sharp(buffer, {
      animated: true,
      limitInputPixels: MAX_PIXELS,
      failOn: 'error',
    });
    const metadata = await image.metadata();
    const swapsDimensions = [5, 6, 7, 8].includes(metadata.orientation ?? 0);
    const width = swapsDimensions ? metadata.height : metadata.width;
    const height = swapsDimensions ? metadata.width : metadata.height;
    if (
      metadata.format !== expectedFormat ||
      !width ||
      !height ||
      (metadata.pages ?? 1) !== 1 ||
      width > MAX_DIMENSION ||
      height > MAX_DIMENSION ||
      width * height > MAX_PIXELS
    ) {
      throw new BadRequestException(
        'Imagem inválida, animada ou fora dos limites permitidos.',
      );
    }

    // metadata alone can accept truncated inputs; decode pixels with the same limits.
    await image.raw().toBuffer();
    return { width, height };
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException('Imagem inválida ou truncada.');
  }
}
