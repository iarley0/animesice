import sharp from 'sharp';
import { MAX_DIMENSION, MAX_PAGE_BYTES, MAX_PIXELS } from './types';

// Conversão de página para WebP dentro do contrato do seed
// (src/manga/manga-seed.service.ts + validateImage em manga-image.ts):
// rotate por EXIF, achata alfa sobre branco, fatia verticalmente páginas
// >6000px ou >24MP em tiras <=4000px (resto <800px funde na tira anterior
// se couber em 6000px e em 24MP), e codifica com escada q88/effort6 ->
// q82/effort4 -> largura <=1600 (q82/effort4). Estourar 4MiB/página após a
// escada é rejeição dura — nunca degrada em silêncio além da escada.

const MAX_INPUT_PIXELS = 100_000_000;
const SLICE_HEIGHT = 4000;
const MERGE_REMAINDER_BELOW = 800;

export interface ConvertOptions {
  maxPageBytes?: number;
}

/**
 * Alturas das tiras verticais para uma imagem já rotacionada de `width` x
 * `height` que precisa de fatiamento (altura >6000 ou área >24MP). Cada tira
 * tem no máximo 4000px e 24MP; um resto final <800px funde na tira anterior
 * quando o resultado cabe em 6000px e em 24MP.
 */
export function planVerticalSlices(width: number, height: number): number[] {
  const maxStripHeight = Math.min(SLICE_HEIGHT, Math.floor(MAX_PIXELS / width));
  const slices: number[] = [];
  let remaining = height;
  while (remaining > 0) {
    let take = Math.min(maxStripHeight, remaining);
    const rest = remaining - take;
    if (
      rest > 0 &&
      rest < MERGE_REMAINDER_BELOW &&
      take + rest <= MAX_DIMENSION &&
      (take + rest) * width <= MAX_PIXELS
    ) {
      take = remaining;
    }
    slices.push(take);
    remaining -= take;
  }
  return slices;
}

interface EncodeAttempt {
  quality: number;
  effort: number;
  resizeWidth?: number;
}

async function encodeWithLadder(
  slice: Buffer,
  width: number,
  maxPageBytes: number,
): Promise<Buffer> {
  const attempts: EncodeAttempt[] = [
    { quality: 88, effort: 6 },
    { quality: 82, effort: 4 },
  ];
  if (width > 1600) {
    attempts.push({ quality: 82, effort: 4, resizeWidth: 1600 });
  }
  for (const attempt of attempts) {
    const pipeline = sharp(slice);
    if (attempt.resizeWidth) {
      pipeline.resize({ width: attempt.resizeWidth });
    }
    const encoded = await pipeline
      .webp({ quality: attempt.quality, effort: attempt.effort })
      .toBuffer();
    if (encoded.length <= maxPageBytes) {
      return encoded;
    }
  }
  throw new Error(
    `Página excede ${maxPageBytes} bytes após a escada de qualidade (q88 -> q82 -> largura 1600)`,
  );
}

/**
 * Converte uma página crua (jpeg/png/webp) em 1..N fatias WebP, na ordem de
 * leitura. Imagens animadas contribuem só o primeiro frame (sharp lê a
 * página 0 por padrão) — o resultado é sempre single-frame, como o seed exige.
 */
export async function convertPageImage(
  input: Buffer,
  options: ConvertOptions = {},
): Promise<Buffer[]> {
  const maxPageBytes = options.maxPageBytes ?? MAX_PAGE_BYTES;
  if (input.length === 0) {
    throw new Error('Imagem de entrada vazia');
  }
  let rotated: Buffer;
  try {
    rotated = await sharp(input, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    })
      .rotate()
      .flatten({ background: '#ffffff' })
      .toBuffer();
  } catch {
    throw new Error('Imagem de entrada inválida ou truncada');
  }
  const metadata = await sharp(rotated).metadata();
  const width = metadata.width;
  const height = metadata.height;
  if (!width || !height) {
    throw new Error('Imagem de entrada sem dimensões');
  }
  if (width > MAX_DIMENSION) {
    throw new Error(
      `Largura ${width}px excede o limite de ${MAX_DIMENSION}px (fatiamento vertical não corrige largura)`,
    );
  }
  const needsSlice = height > MAX_DIMENSION || width * height > MAX_PIXELS;
  const slices = needsSlice ? planVerticalSlices(width, height) : [height];

  const converted: Buffer[] = [];
  let top = 0;
  for (const sliceHeight of slices) {
    const slice =
      slices.length === 1
        ? rotated
        : await sharp(rotated)
            .extract({ left: 0, top, width, height: sliceHeight })
            .toBuffer();
    converted.push(await encodeWithLadder(slice, width, maxPageBytes));
    top += sliceHeight;
  }
  return converted;
}
