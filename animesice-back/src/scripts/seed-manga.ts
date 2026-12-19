import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaModule } from '@/prisma/prisma.module';
import { MangaModule } from '@/manga/manga.module';
import { MangaSeedService } from '@/manga/manga-seed.service';

@Module({ imports: [PrismaModule, MangaModule] })
class SeedContextModule {}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  let database: URL | undefined;
  try {
    if (databaseUrl) database = new URL(databaseUrl);
  } catch {
    database = undefined;
  }
  if (
    !database ||
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    !database.hostname ||
    database.pathname.length < 2
  ) {
    console.error('MANGA seed exige DATABASE_URL PostgreSQL válida.');
    process.exitCode = 1;
    return;
  }

  let app:
    | Awaited<ReturnType<typeof NestFactory.createApplicationContext>>
    | undefined;
  try {
    app = await NestFactory.createApplicationContext(SeedContextModule, {
      logger: ['error', 'warn'],
    });
    const summary = await app.get(MangaSeedService).run();
    console.info(
      `Manga seed: ${summary.imported} importados, ${summary.skipped} ignorados, ${summary.failures.length} falhas`,
    );
    for (const failure of summary.failures) console.error(failure);
    if (summary.failures.length) process.exitCode = 1;
  } catch {
    console.error('Falha ao iniciar ou executar o manga seed.');
    process.exitCode = 1;
  } finally {
    await app?.close();
  }
}

void main();
