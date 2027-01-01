import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { IoAdapter } from '@nestjs/platform-socket.io';
import cookieParser from 'cookie-parser';
import sharp from 'sharp';
import { AppModule } from '@/app.module';
import { HttpExceptionFilter } from '@/common/filters/http-exception.filter';
import { LoggingInterceptor } from '@/common/interceptors/logging.interceptor';
import { BigIntSerializationInterceptor } from '@/common/interceptors/bigint-serialization.interceptor';
import { setupOutboundProxy } from '@/common/outbound-proxy';

async function bootstrap() {
  setupOutboundProxy();

  // libvips mantém cache próprio de operações e threads; sem limite, compete
  // com o Chromium pelo teto de memória do cgroup (oom-killer acionado por
  // `libvips worker` enquanto o browser ocupava ~700 MB).
  sharp.cache({ files: 0, items: 50, memory: 32 });
  sharp.concurrency(1);

  // bodyParser:false para registrar os parsers com o limite real do projeto.
  // O default do Nest/Express é 100kb, incompatível com endpoints que recebem
  // SVG inline (admin de capas aceita até 2 MiB em
  // sanitizeCardBackSvg) — acima disso o body-parser responde 413 antes do
  // controller.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const bodyLimit = process.env.BODY_LIMIT || '3mb';
  app.use(json({ limit: bodyLimit }));
  app.use(urlencoded({ extended: true, limit: bodyLimit }));

  assertSecrets();

  app.use(cookieParser());

  // HSTS — tell browsers to use HTTPS for 1 year (incl. subdomains).
  app.use(
    (
      req: import('express').Request,
      res: import('express').Response,
      next: import('express').NextFunction,
    ) => {
      if (process.env.NODE_ENV === 'production') {
        res.setHeader(
          'Strict-Transport-Security',
          'max-age=31536000; includeSubDomains; preload',
        );
      }
      next();
    },
  );

  // Global prefix
  const apiPrefix = process.env.API_PREFIX || 'api';
  app.setGlobalPrefix(apiPrefix);

  // CORS: com cookie httpOnly, origins devem ser explícitas. Sem CORS_ORIGIN
  // configurado, cross-origin fica desabilitado (origin: false).
  const corsOrigins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : false,
    credentials: process.env.CORS_CREDENTIALS === 'true',
  });

  // Proteção contra CSRF em mutações autenticadas por cookie:
  // valida Origin (com fallback em Referer e Sec-Fetch-Site) contra a allowlist
  // e a própria origem da API (webhooks explícitos e clientes sem sessão passam).
  const allowedOrigins = new Set(corsOrigins);
  for (const envUrl of [
    process.env.FRONTEND_URL,
    process.env.PUBLIC_BACKEND_URL,
  ]) {
    if (!envUrl) continue;
    try {
      allowedOrigins.add(new URL(envUrl).origin);
    } catch {
      // ignora URL inválida na env
    }
  }
  const webhookPaths = new Set([
    `/${apiPrefix}/vip/webhook`,
    `/${apiPrefix}/donations/webhook`,
    `/${apiPrefix}/billing/crystals/webhook`,
    `/${apiPrefix}/gacha/bypass/webhook`,
  ]);
  app.use(
    (
      req: import('express').Request,
      res: import('express').Response,
      next: import('express').NextFunction,
    ) => {
      const method = req.method.toUpperCase();
      const isMutation =
        method === 'POST' ||
        method === 'PUT' ||
        method === 'PATCH' ||
        method === 'DELETE';
      const hasSessionCookie = Boolean(
        (req.cookies as Record<string, unknown> | undefined)?.access_token ||
        (req.cookies as Record<string, unknown> | undefined)?.refresh_token,
      );
      if (isMutation && hasSessionCookie && !webhookPaths.has(req.path)) {
        const host = req.get('host');
        const ownOrigin = host ? `${req.protocol}://${host}` : undefined;
        let sourceOrigin = req.get('origin');
        if (!sourceOrigin) {
          const referer = req.get('referer');
          if (referer) {
            try {
              sourceOrigin = new URL(referer).origin;
            } catch {
              sourceOrigin = 'invalid';
            }
          }
        }
        const secFetchSite = req.get('sec-fetch-site')?.toLowerCase();
        const isAllowedOrigin = (origin: string) =>
          allowedOrigins.has(origin) ||
          (ownOrigin !== undefined && origin === ownOrigin);

        if (
          (sourceOrigin && !isAllowedOrigin(sourceOrigin)) ||
          (secFetchSite === 'cross-site' &&
            (!sourceOrigin || !isAllowedOrigin(sourceOrigin)))
        ) {
          res.status(403).json({
            statusCode: 403,
            message: 'Origem não autorizada.',
          });
          return;
        }
      }
      next();
    },
  );

  // Global filters
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global interceptors
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new BigIntSerializationInterceptor(),
  );

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger configuration
  const config = new DocumentBuilder()
    .setTitle('AnimesIce API')
    .setDescription(
      'AnimesIce backend - API de catálogo de animes com streaming, auth e Prisma',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter JWT token',
        in: 'header',
      },
      'JWT-auth',
    )
    .addTag('health', 'Endpoints de health check')
    .addTag('auth', 'Endpoints de autenticação')
    .addTag('user', 'Gerenciamento de usuários')
    .addTag('anime', 'Catálogo de animes')
    .addTag('genre', 'Gêneros de animes')
    .addTag('episode', 'Episódios de animes')
    .addTag('streaming', 'Streaming de vídeos com token')
    .addTag('comment', 'Comentários de usuários')
    .addTag('rating', 'Avaliações de animes')
    .addTag('favorite', 'Favoritos do usuário')
    .addTag('watch-history', 'Histórico e progresso de visualização')
    .addTag('notification', 'Notificações do usuário')
    .addTag('blog', 'Artigos públicos e CMS editorial')
    .addTag('room', 'Salas de watch party')
    .build();

  const swaggerPath = process.env.SWAGGER_PATH || 'api/docs';
  const enableSwagger =
    process.env.NODE_ENV !== 'production' ||
    process.env.SWAGGER_ENABLE === 'true';

  if (enableSwagger) {
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(swaggerPath, app, document, {
      customSiteTitle: 'AnimesIce API Docs',
      customfavIcon: 'https://nestjs.com/img/logo-small.svg',
      customCss: '.swagger-ui .topbar { display: none }',
    });
  }

  const port = process.env.PORT || 3000;

  app.useWebSocketAdapter(new IoAdapter(app));

  await app.listen(port);

  console.log(
    `\n🚀 Application is running on: http://localhost:${port}/${apiPrefix}`,
  );
  if (enableSwagger) {
    console.log(
      `📚 Swagger documentation: http://localhost:${port}/${swaggerPath}\n`,
    );
  }
}

const PLACEHOLDER_SECRETS = new Set([
  'your-access-secret',
  'your-refresh-secret',
]);

function assertSecrets(): void {
  const secrets = [
    ['JWT_ACCESS_SECRET', process.env.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', process.env.JWT_REFRESH_SECRET],
    ['TURNSTILE_SECRET', process.env.TURNSTILE_SECRET],
  ] as const;

  for (const [name, value] of secrets) {
    const isProdTestTurnstile =
      name === 'TURNSTILE_SECRET' &&
      process.env.NODE_ENV === 'production' &&
      Boolean(value?.startsWith('1x'));
    const insecure =
      !value ||
      value.length < 32 ||
      PLACEHOLDER_SECRETS.has(value) ||
      isProdTestTurnstile;
    if (!insecure) continue;

    const message = isProdTestTurnstile
      ? '[env] TURNSTILE_SECRET usa chave de teste (1x...) em produção. Configure uma chave real (0x4...).'
      : `[env] ${name} ausente, curto demais ou placeholder. Gere um secret forte (>= 32 chars).`;
    if (process.env.NODE_ENV === 'production') {
      throw new Error(message);
    }
    console.warn(message);
  }
}

void bootstrap();
