import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const now = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          this.log(context, now, null);
        },
        error: (err: unknown) => {
          this.log(context, now, err);
        },
      }),
    );
  }

  private log(context: ExecutionContext, now: number, err: unknown): void {
    const req = context.switchToHttp().getRequest<Request>();
    const safePath = (req.originalUrl ?? req.url).split('?')[0];
    const elapsed = Date.now() - now;
    if (err !== null) {
      const status = err instanceof HttpException ? err.getStatus() : 500;
      if (status >= 400 && status < 500) {
        this.logger.warn(`${req.method} ${safePath} ${status} ${elapsed}ms`);
      } else {
        this.logger.error(`${req.method} ${safePath} ${status} ${elapsed}ms`);
      }
    } else {
      this.logger.log(`${req.method} ${safePath} ${elapsed}ms`);
    }
  }
}
