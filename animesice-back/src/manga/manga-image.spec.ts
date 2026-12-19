import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { validateImage } from './manga-image';

describe('validateImage', () => {
  async function make(format: 'jpeg' | 'png' | 'webp', animated = false) {
    return sharp({
      create: { width: 32, height: 24, channels: 3, background: '#4488aa' },
    })
      .toFormat(format, format === 'webp' && animated ? { loop: 0 } : {})
      .toBuffer();
  }

  it.each([
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
  ] as const)('decodes %s dimensions', async (format, mime) => {
    await expect(validateImage(await make(format), mime)).resolves.toEqual({
      width: 32,
      height: 24,
    });
  });

  it('rejects a MIME that does not match the image signature', async () => {
    await expect(
      validateImage(await make('png'), 'image/jpeg'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns display dimensions for JPEG EXIF orientations 5 through 8', async () => {
    const oriented = await sharp({
      create: { width: 32, height: 24, channels: 3, background: '#4488aa' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    await expect(validateImage(oriented, 'image/jpeg')).resolves.toEqual({
      width: 24,
      height: 32,
    });
  });

  it('rejects unsupported MIME types and empty inputs', async () => {
    await expect(
      validateImage(Buffer.from('x'), 'image/gif'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      validateImage(Buffer.alloc(0), 'image/png'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects truncated files after attempting a full decode', async () => {
    const image = await make('jpeg');
    await expect(
      validateImage(image.subarray(0, image.length - 8), 'image/jpeg'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects oversized dimensions and pixel counts', async () => {
    const oversized = await sharp({
      create: { width: 6001, height: 1, channels: 3, background: '#000' },
    })
      .png()
      .toBuffer();
    await expect(validateImage(oversized, 'image/png')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
