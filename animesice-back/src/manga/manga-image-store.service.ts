import { Injectable } from '@nestjs/common';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type GetObjectCommandOutput,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';

interface TransformableStream {
  transformToByteArray: () => Promise<Uint8Array>;
}

@Injectable()
export class MangaImageStore {
  private readonly client: S3Client | null = null;
  private readonly bucket = process.env.MANGA_OBJECT_STORAGE_BUCKET ?? '';
  private readonly prefix = (
    process.env.MANGA_OBJECT_STORAGE_PREFIX ?? 'manga-pages'
  )
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');

  constructor() {
    if (process.env.MANGA_OBJECT_STORAGE_ENABLED !== 'true') return;

    const endpoint = process.env.MANGA_OBJECT_STORAGE_ENDPOINT;
    const accessKeyId = process.env.MANGA_OBJECT_STORAGE_ACCESS_KEY_ID;
    const secretAccessKey = process.env.MANGA_OBJECT_STORAGE_SECRET_ACCESS_KEY;
    if (!endpoint || !this.bucket || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'MANGA_OBJECT_STORAGE_* incompleto: endpoint, bucket, access key e secret são obrigatórios quando storage está habilitado.',
      );
    }

    this.client = new S3Client({
      endpoint,
      region: process.env.MANGA_OBJECT_STORAGE_REGION || 'auto',
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle:
        process.env.MANGA_OBJECT_STORAGE_FORCE_PATH_STYLE === 'true',
    });
  }

  isEnabled(): boolean {
    return this.client !== null;
  }

  objectKeyForHash(hash: string): string {
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      throw new Error(`Hash de página inválido: ${hash}`);
    }
    return `${this.prefix}/${hash.slice(0, 2)}/${hash}.webp`;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    const client = this.requireClient();
    await client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ContentLength: body.length,
      }),
    );
  }

  async get(key: string): Promise<Buffer> {
    const client = this.requireClient();
    const output = await client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return MangaImageStore.readBody(output);
  }

  private requireClient(): S3Client {
    if (!this.client) throw new Error('MangaImageStore desabilitado.');
    return this.client;
  }

  private static async readBody(
    output: GetObjectCommandOutput,
  ): Promise<Buffer> {
    const body = output.Body;
    if (!body) throw new Error('Objeto de página vazio no storage.');

    const transformable = body as TransformableStream;
    if (typeof transformable.transformToByteArray === 'function') {
      return Buffer.from(await transformable.transformToByteArray());
    }
    if (body instanceof Readable) {
      const chunks: Buffer[] = [];
      for await (const chunk of body) {
        chunks.push(
          Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array),
        );
      }
      return Buffer.concat(chunks);
    }
    throw new Error('Formato de corpo S3 não suportado.');
  }
}
