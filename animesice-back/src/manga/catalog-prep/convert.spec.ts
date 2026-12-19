import sharp from 'sharp';
import { convertPageImage, planVerticalSlices } from './convert';

async function solidPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: '#336699' },
  })
    .png()
    .toBuffer();
}

async function dims(
  buffer: Buffer,
): Promise<{ width: number; height: number }> {
  const metadata = await sharp(buffer).metadata();
  return { width: metadata.width ?? 0, height: metadata.height ?? 0 };
}

function assertWebp(buffer: Buffer): void {
  expect(buffer.toString('ascii', 0, 4)).toBe('RIFF');
  expect(buffer.toString('ascii', 8, 12)).toBe('WEBP');
}

describe('planVerticalSlices', () => {
  it('fundirá resto <800px na tira anterior quando cabe em 6000px/24MP', () => {
    expect(planVerticalSlices(800, 4500)).toEqual([4500]);
    expect(planVerticalSlices(800, 8500)).toEqual([4000, 4500]);
  });

  it('mantém resto >=800px como tira própria', () => {
    expect(planVerticalSlices(800, 4800)).toEqual([4000, 800]);
    expect(planVerticalSlices(800, 10000)).toEqual([4000, 4000, 2000]);
  });

  it('não funde resto quando a fusão estoura 24MP', () => {
    expect(planVerticalSlices(6000, 4500)).toEqual([4000, 500]);
  });
});

describe('convertPageImage', () => {
  it('converte PNG comum em um único WebP single-frame', async () => {
    const slices = await convertPageImage(await solidPng(32, 24));
    expect(slices).toHaveLength(1);
    assertWebp(slices[0]!);
    await expect(dims(slices[0]!)).resolves.toEqual({ width: 32, height: 24 });
  });

  it('fatia PNG vertical alto em tiras <=4000px na ordem de leitura', async () => {
    const slices = await convertPageImage(await solidPng(100, 9000));
    expect(slices).toHaveLength(3);
    const heights: number[] = [];
    for (const slice of slices) {
      assertWebp(slice);
      const size = await dims(slice);
      expect(size.width).toBe(100);
      heights.push(size.height);
    }
    expect(heights).toEqual([4000, 4000, 1000]);
  });

  it('aplica orientação EXIF antes de fatiar (imagem deitada vira alta)', async () => {
    const stored = await sharp({
      create: { width: 9000, height: 100, channels: 3, background: '#336699' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const slices = await convertPageImage(stored);
    expect(slices).toHaveLength(3);
    await expect(dims(slices[0]!)).resolves.toEqual({
      width: 100,
      height: 4000,
    });
  });

  it('achata alfa sobre branco (saída sem canal alfa)', async () => {
    const transparent = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    const slices = await convertPageImage(transparent);
    const metadata = await sharp(slices[0]).metadata();
    expect(metadata.hasAlpha).toBeFalsy();
    expect(metadata.channels).toBeLessThan(4);
  });

  it('rejeita largura >6000px (fatiamento vertical não corrige largura)', async () => {
    await expect(convertPageImage(await solidPng(6001, 10))).rejects.toThrow(
      /Largura 6001px/,
    );
  });

  it('rejeita entrada vazia ou inválida', async () => {
    await expect(convertPageImage(Buffer.alloc(0))).rejects.toThrow(/vazia/);
    await expect(convertPageImage(Buffer.from('não é imagem'))).rejects.toThrow(
      /inválida/,
    );
  });

  it('rejeita quando nem a escada cabe no teto de bytes por página', async () => {
    await expect(
      convertPageImage(await solidPng(32, 24), { maxPageBytes: 10 }),
    ).rejects.toThrow(/escada de qualidade/);
  });
});
