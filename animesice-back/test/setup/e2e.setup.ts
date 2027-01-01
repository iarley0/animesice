import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { Server } from 'node:http';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import { AppModule } from '@/app.module';
import { PrismaService } from '@/prisma/prisma.service';
import { MailService } from '@/mail/mail.service';

let app: INestApplication;
let prismaService: PrismaService;

const mockMailService = {
  send: jest.fn().mockResolvedValue(true),
  sendVerificationCode: jest.fn().mockResolvedValue(true),
};

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(MailService)
    .useValue(mockMailService)
    .compile();

  app = moduleRef.createNestApplication();
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.init();

  prismaService = moduleRef.get<PrismaService>(PrismaService);

  // Salvaguarda contra limpeza acidental em banco que não seja de teste:
  // exige host local/descartável E nome de banco explicitamente de teste.
  const dbUrl = process.env.DATABASE_URL ?? '';
  let isSafeTestDb: boolean;
  try {
    const parsed = new URL(dbUrl);
    const host = parsed.hostname.toLowerCase();
    const dbName = parsed.pathname.replace(/^\/+/, '');
    const isLocalHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === 'postgres' ||
      host === 'db';
    const isTestName = /^(?:.*[-_])?test$/i.test(dbName);
    isSafeTestDb = isLocalHost && isTestName;
  } catch {
    isSafeTestDb = false;
  }
  if (!isSafeTestDb) {
    throw new Error(
      'E2E setup recusou executar deleteMany fora de um banco local de teste.',
    );
  }

  // Clean up any existing data
  await prismaService.refreshToken.deleteMany();
  await prismaService.user.deleteMany();
});

afterAll(async () => {
  try {
    if (prismaService) {
      await prismaService.refreshToken.deleteMany();
      await prismaService.user.deleteMany();
    }

    if (app) {
      await app.close();
    }
  } finally {
    if (prismaService) {
      await prismaService.$disconnect();
    }
  }
});

export function getApp(): INestApplication {
  return app;
}

/**
 * HTTP server tipado para o supertest. INestApplication#getHttpServer()
 * retorna `any` no @nestjs/common; o adapter Express expoe o http.Server.
 */
export function getHttpServer(): Server {
  return app.getHttpServer() as Server;
}

export function getPrismaService(): PrismaService {
  return prismaService;
}

import { Role } from '@prisma/client';

export async function createTestUser(
  email: string = 'test@example.com',
  password: string = 'Test123!',
  name: string = 'Test User',
  role: Role = Role.USER,
  isVerified: boolean = false,
) {
  return prismaService.user.create({
    data: {
      email,
      password: await bcrypt.hash(password, 1),
      name,
      role,
      isVerified,
    },
  });
}
