import { of } from 'rxjs';
import { BigIntSerializationInterceptor } from '@/common/interceptors/bigint-serialization.interceptor';

describe('BigIntSerializationInterceptor', () => {
  it('serializes nested bigint values as strings', (done) => {
    const interceptor = new BigIntSerializationInterceptor();
    const next = { handle: () => of({ balance: 12n, nested: { total: 4n } }) };

    interceptor.intercept({} as never, next).subscribe((value) => {
      expect(value).toEqual({ balance: '12', nested: { total: '4' } });
      done();
    });
  });

  it('skips JSON round-trip when payload has no BigInt (preserves Date, Uint8Array, circular)', (done) => {
    const interceptor = new BigIntSerializationInterceptor();
    const createdAt = new Date('2026-12-31T00:00:00Z');
    const bytes = new Uint8Array([1, 2, 3]);
    const payload: Record<string, unknown> = {
      ok: true,
      createdAt,
      bytes,
      list: [1, 'a', null],
    };
    payload.self = payload;
    const next = { handle: () => of(payload) };

    interceptor.intercept({} as never, next).subscribe((value) => {
      expect(value).toBe(payload);
      expect((value as { createdAt: unknown }).createdAt).toBe(createdAt);
      expect((value as { bytes: unknown }).bytes).toBe(bytes);
      done();
    });
  });
});
