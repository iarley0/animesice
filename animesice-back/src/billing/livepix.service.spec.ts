import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { LivePixService } from './livepix.service';

describe('LivePixService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reports provider errors separately from a payment that is not found', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access_token: 'token', expires_in: 3600 }),
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const service = new LivePixService({
      get: () => 'configured',
    } as unknown as ConfigService);

    await expect(service.isPaid('ref', 299)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('reports interrupted response bodies as provider outages', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: jest
        .fn()
        .mockRejectedValue(new DOMException('Timed out', 'TimeoutError')),
    } as unknown as Response);
    const service = new LivePixService({
      get: () => 'configured',
    } as unknown as ConfigService);
    await expect(service.isPaid('ref', 299)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('rejects an incomplete checkout response from the provider', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access_token: 'token', expires_in: 3600 }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { reference: 'ref' } })),
      );
    const service = new LivePixService({
      get: () => 'configured',
    } as unknown as ConfigService);
    await expect(
      service.createBypassCharge('user', 299, 'https://app/gacha'),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('keeps the timeout active while reading the provider response', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    jest
      .spyOn(global, 'fetch')
      .mockImplementationOnce((_url, init) => {
        return Promise.resolve({
          ok: true,
          json: () => {
            expect(init?.signal).toBe(timeout.mock.results[0]?.value);
            return Promise.resolve({ access_token: 'token', expires_in: 3600 });
          },
        } as Response);
      })
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] })));
    const service = new LivePixService({
      get: () => 'configured',
    } as unknown as ConfigService);

    await expect(service.isPaid('ref', 299)).resolves.toBe(false);
    expect(timeout).toHaveBeenNthCalledWith(1, 15_000);
    expect(timeout).toHaveBeenNthCalledWith(2, 15_000);
  });

  it.each([
    [[], false],
    [[{ reference: 'ref', amount: 299, currency: 'BRL' }], true],
    [[{ reference: 'other', amount: 299, currency: 'BRL' }], false],
    [[{ reference: 'ref', amount: 298, currency: 'BRL' }], false],
    [[{ reference: 'ref', amount: 299, currency: 'BNB' }], false],
    [[{ reference: 'ref', amount: 299 }], false],
  ])('valida pagamento recebido %j', async (payments, expected) => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ access_token: 'token', expires_in: 3600 }),
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: payments })));
    const service = new LivePixService({
      get: () => 'configured',
    } as unknown as ConfigService);

    await expect(service.isPaid('ref', 299)).resolves.toBe(expected);
    const url = fetchMock.mock.calls[1]?.[0] as URL;
    expect(url.pathname).toBe('/v2/payments');
    expect(url.searchParams.get('reference')).toBe('ref');
    expect(url.searchParams.get('currency')).toBe('BRL');
  });

  it('cria bypass como pagamento, não como mensagem', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ access_token: 'token', expires_in: 3600 }),
        {
          status: 200,
        },
      ),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ access_token: 'token', expires_in: 3600 }),
        {
          status: 200,
        },
      ),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: { reference: 'ref-1', redirectUrl: 'https://checkout' },
        }),
        { status: 201 },
      ),
    );

    const service = new LivePixService({
      get: (key: string) =>
        ({ LIVEPIX_CLIENT_ID: 'id', LIVEPIX_CLIENT_SECRET: 'secret' })[key],
    } as ConfigService);

    await expect(
      service.createBypassCharge('ignored', 299, 'https://app/gacha'),
    ).resolves.toEqual({
      reference: 'ref-1',
      checkoutUrl: 'https://checkout',
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://api.livepix.gg/v2/payments',
    );

    fetchMock.mockRestore();
  });
});
