import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Prisma conhecido fora de serviços: evita 500 genérico sem mudar
    // contratos existentes (serviços que já mapeiam continuam vencendo).
    // Erros do body-parser entram pelo mesmo caminho: sem isto, payload acima
    // do limite chega como 500 "Internal server error" e esconde a causa.
    const mapped = mapPrismaError(exception) ?? mapBodyParserError(exception);
    const httpException =
      exception instanceof HttpException ? exception : mapped;

    const status = httpException
      ? httpException.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Diagnóstico: loga resumo seguro de erros não-HttpException (500 engolidos).
    // Path sem query string — tokens em ?token= não vazam para logs.
    const safePath = (request.originalUrl ?? request.url).split('?')[0];
    if (!httpException) {
      const requestId = extractCorrelationId(request);
      response.setHeader?.('X-Request-Id', requestId);
      const name = exception instanceof Error ? exception.name : 'UnknownError';
      const code = extractErrorCode(exception);
      const causeName =
        exception instanceof Error && exception.cause instanceof Error
          ? exception.cause.name
          : undefined;
      const frames =
        exception instanceof Error ? extractSafeStackFrames(exception) : '';
      const meta = [
        code ? `code=${code}` : '',
        causeName ? `cause=${causeName}` : '',
        frames ? `at=${frames}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      const detail =
        process.env.NODE_ENV === 'production'
          ? [name, meta].filter(Boolean).join(' ')
          : exception instanceof Error
            ? `${name}: ${exception.message.split('\n')[0]?.slice(0, 240) ?? ''}${meta ? ` (${meta})` : ''}`
            : name;
      this.logger.error(
        `UNCAUGHT [req=${requestId}] on ${request.method} ${safePath}: ${detail}`,
      );
    }

    const errorResponse = httpException
      ? httpException.getResponse()
      : 'Internal server error';

    const message =
      typeof errorResponse === 'object' &&
      errorResponse !== null &&
      'message' in errorResponse
        ? errorResponse.message
        : errorResponse;

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: safePath,
      message,
    });
  }
}

function extractCorrelationId(request: Request): string {
  const header =
    typeof request.get === 'function'
      ? request.get('x-request-id')
      : typeof request.headers?.['x-request-id'] === 'string'
        ? request.headers['x-request-id']
        : undefined;
  const sanitized = header?.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64);
  return sanitized || randomUUID();
}

function extractErrorCode(exception: unknown): string | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const code = (exception as { code?: unknown }).code;
  if (typeof code === 'string' || typeof code === 'number') {
    return String(code).slice(0, 32);
  }
  return undefined;
}

function extractSafeStackFrames(error: Error): string {
  if (!error.stack) return '';
  return error.stack
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '))
    .map((line) => {
      const match =
        /([A-Za-z0-9_./-]+\/(?:dist|src)\/[A-Za-z0-9_./-]+:\d+:\d+)/.exec(line);
      if (!match?.[1]) return null;
      const idx = match[1].lastIndexOf('/src/');
      const distIdx = match[1].lastIndexOf('/dist/');
      const cut = Math.max(idx, distIdx);
      return cut >= 0 ? match[1].slice(cut + 1) : match[1];
    })
    .filter((frame): frame is string => Boolean(frame))
    .slice(0, 3)
    .join(' <- ');
}

function prismaCode(exception: unknown): string | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const code = (exception as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

function bodyParserType(exception: unknown): string | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const type = (exception as { type?: unknown }).type;
  return typeof type === 'string' ? type : undefined;
}

// body-parser lança http-errors (type/status), não HttpException do Nest: sem
// isto, body acima de BODY_LIMIT vira 500 "Internal server error" e esconde a
// causa (travou o admin de capas com SVG grande). JSON malformado já chega
// convertido pelo Nest, então só entity.too.large é mapeado aqui.
function mapBodyParserError(exception: unknown): HttpException | null {
  if (bodyParserType(exception) === 'entity.too.large') {
    return new HttpException(
      'Payload muito grande.',
      HttpStatus.PAYLOAD_TOO_LARGE,
    );
  }
  return null;
}

// Mapeia apenas códigos estáveis do Prisma para 4xx sem vazar detalhe interno.
// P2002 conflito de unicidade, P2025 registro ausente em corrida,
// P2003/P2014 violação de FK/relação.
function mapPrismaError(exception: unknown): HttpException | null {
  switch (prismaCode(exception)) {
    case 'P2002':
      return new HttpException('Conflito de unicidade.', HttpStatus.CONFLICT);
    case 'P2025':
      return new HttpException(
        'Registro não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    case 'P2003':
    case 'P2014':
      return new HttpException('Referência inválida.', HttpStatus.BAD_REQUEST);
    default:
      return null;
  }
}
