import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';

function containsBigInt(value: unknown, seen: WeakSet<object>): boolean {
  if (typeof value === 'bigint') return true;
  if (value === null || typeof value !== 'object') return false;
  if (value instanceof Date || ArrayBuffer.isView(value)) return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (containsBigInt(item, seen)) return true;
    }
    return false;
  }
  for (const nested of Object.values(value)) {
    if (containsBigInt(nested, seen)) return true;
  }
  return false;
}

@Injectable()
export class BigIntSerializationInterceptor implements NestInterceptor<
  unknown,
  unknown
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (!containsBigInt(value, new WeakSet())) {
          return value;
        }
        const serialized = JSON.stringify(value, (_key, nested: unknown) =>
          typeof nested === 'bigint' ? nested.toString() : nested,
        );
        return serialized === undefined
          ? value
          : (JSON.parse(serialized) as unknown);
      }),
    );
  }
}
