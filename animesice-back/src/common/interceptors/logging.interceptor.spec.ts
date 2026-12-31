import { of, throwError } from 'rxjs';
import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { LoggingInterceptor } from '@/common/interceptors/logging.interceptor';

describe('LoggingInterceptor', () => {
  let interceptor: LoggingInterceptor;
  let logSpy: jest.SpyInstance;

  function buildContext(request: any): any {
    return {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;
  }

  function runTest(context: any): Promise<void> {
    return new Promise((resolve) => {
      interceptor
        .intercept(context, { handle: () => of(null) } as any)
        .subscribe({ next: () => resolve(), error: () => resolve() });
    });
  }

  beforeEach(() => {
    interceptor = new LoggingInterceptor();
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('loga método e caminho sem query string', async () => {
    await runTest(
      buildContext({
        method: 'GET',
        originalUrl: '/api/animes?page=2',
        url: '/api/animes',
      }),
    );

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^GET \/api\/animes \d+ms$/),
    );
  });

  it('usa request.url como fallback quando originalUrl não existe', async () => {
    await runTest(buildContext({ method: 'POST', url: '/api/login' }));

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^POST \/api\/login \d+ms$/),
    );
  });

  it('loga apenas a parte do path antes da query string', async () => {
    await runTest(
      buildContext({
        method: 'DELETE',
        originalUrl: '/api/episodes?force=true',
        url: '/api/episodes',
      }),
    );

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^DELETE \/api\/episodes \d+ms$/),
    );
  });

  it('separa erros 4xx em warn e 5xx em error sem vazar query string', async () => {
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    await new Promise<void>((resolve) => {
      interceptor
        .intercept(
          buildContext({ method: 'GET', originalUrl: '/api/x?token=1' }),
          {
            handle: () =>
              throwError(
                () => new HttpException('not found', HttpStatus.NOT_FOUND),
              ),
          } as never,
        )
        .subscribe({ error: () => resolve() });
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^GET \/api\/x 404 \d+ms$/),
    );
    expect(errorSpy).not.toHaveBeenCalled();

    await new Promise<void>((resolve) => {
      interceptor
        .intercept(
          buildContext({ method: 'POST', originalUrl: '/api/boom?secret=1' }),
          {
            handle: () => throwError(() => new Error('unexpected')),
          } as never,
        )
        .subscribe({ error: () => resolve() });
    });
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^POST \/api\/boom 500 \d+ms$/),
    );
  });
});
