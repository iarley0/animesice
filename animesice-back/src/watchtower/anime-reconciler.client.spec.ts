import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import {
  AnimeReconcilerClient,
  RECONCILER_PROTOCOL_VERSION,
  runAnimeReconciler,
  validateReconcileBatchResponse,
} from './anime-reconciler.client';

jest.mock('node:child_process', () => ({ spawn: jest.fn() }));

const spawnMock = spawn as jest.MockedFunction<typeof spawn>;

class FakeChild extends EventEmitter {
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  stdin = Object.assign(new EventEmitter(), {
    written: '',
    end(chunk: string) {
      this.written += chunk;
    },
  });
  kill = jest.fn();
}

describe('AnimeReconcilerClient & protocol', () => {
  beforeEach(() => {
    spawnMock.mockReset();
  });

  const sampleRequest = {
    protocolVersion: RECONCILER_PROTOCOL_VERSION,
    items: [
      {
        animeId: 'anime-1',
        title: 'Sousou no Frieren',
        candidates: [
          {
            provider: 'ANILIST',
            externalId: '154587',
            title: 'Sousou no Frieren',
          },
        ],
      },
    ],
  };

  it('envia lote JSON em stdin e valida resposta JSON de stdout', async () => {
    const child = new FakeChild();
    spawnMock.mockReturnValue(child as unknown as ReturnType<typeof spawn>);

    const promise = runAnimeReconciler('/bin/reconciler', sampleRequest, 5000);
    child.stdout.emit(
      'data',
      Buffer.from(
        JSON.stringify({
          protocolVersion: 1,
          thresholds: { autoMatch: 0.82, review: 0.6, minGap: 0.15 },
          results: [
            {
              animeId: 'anime-1',
              decision: 'AUTO_MATCH',
              blockingKeys: ['t:sousou no frieren'],
              matched: {
                provider: 'ANILIST',
                externalId: '154587',
                relation: 'EXACT',
                season: null,
                score: 0.98,
                breakdown: [{ component: 'title', score: 1.0 }],
              },
              candidates: [
                {
                  provider: 'ANILIST',
                  externalId: '154587',
                  relation: 'EXACT',
                  season: null,
                  score: 0.98,
                  breakdown: [{ component: 'title', score: 1.0 }],
                },
              ],
            },
          ],
        }),
      ),
    );
    child.emit('close', 0);

    const res = await promise;
    expect(spawnMock).toHaveBeenCalledWith('/bin/reconciler', [], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    expect(JSON.parse(child.stdin.written)).toEqual(sampleRequest);
    expect(res.results[0]?.decision).toBe('AUTO_MATCH');
    expect(res.results[0]?.matched?.externalId).toBe('154587');
  });

  it('rejeita saída JSON truncada sem aceitar match parcial', async () => {
    const child = new FakeChild();
    spawnMock.mockReturnValue(child as unknown as ReturnType<typeof spawn>);

    const promise = runAnimeReconciler('/bin/reconciler', sampleRequest, 5000);
    child.stdout.emit('data', Buffer.from('{"protocolVersion":1,"results":['));
    child.emit('close', 0);

    await expect(promise).rejects.toThrow();
  });

  it('rejeita versão de protocolo desconhecida na requisição e na resposta', async () => {
    await expect(
      runAnimeReconciler(
        '/bin/reconciler',
        { ...sampleRequest, protocolVersion: 99 },
        5000,
      ),
    ).rejects.toThrow('Versão de protocolo não suportada');

    expect(() =>
      validateReconcileBatchResponse({
        protocolVersion: 2,
        thresholds: { autoMatch: 0.82, review: 0.6, minGap: 0.15 },
        results: [],
      }),
    ).toThrow('Versão de protocolo desconhecida');
  });

  it('rejeita scores fora do intervalo [0, 1]', () => {
    expect(() =>
      validateReconcileBatchResponse({
        protocolVersion: 1,
        thresholds: { autoMatch: 0.82, review: 0.6, minGap: 0.15 },
        results: [
          {
            animeId: 'anime-1',
            decision: 'AUTO_MATCH',
            blockingKeys: [],
            matched: {
              provider: 'ANILIST',
              externalId: '1',
              relation: 'EXACT',
              season: null,
              score: 1.5,
              breakdown: [],
            },
            candidates: [],
          },
        ],
      }),
    ).toThrow('fora do intervalo [0, 1]');
  });

  it('propaga falha de processo (exit code != 0) com mensagem de stderr', async () => {
    const child = new FakeChild();
    spawnMock.mockReturnValue(child as unknown as ReturnType<typeof spawn>);

    const promise = runAnimeReconciler('/bin/reconciler', sampleRequest, 5000);
    child.stderr.emit(
      'data',
      Buffer.from('[anime-reconciler] invalid JSON request'),
    );
    child.emit('close', 1);

    await expect(promise).rejects.toThrow('invalid JSON request');
  });

  it('interrompe processo em timeout e rejeita', async () => {
    jest.useFakeTimers();
    try {
      const child = new FakeChild();
      spawnMock.mockReturnValue(child as unknown as ReturnType<typeof spawn>);

      const promise = runAnimeReconciler('/bin/reconciler', sampleRequest, 500);
      jest.advanceTimersByTime(600);

      await expect(promise).rejects.toThrow('Timeout no anime-reconciler');
      expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    } finally {
      jest.useRealTimers();
    }
  });

  it('usa WT_RECONCILER_BIN quando definido e default /usr/local/bin/anime-reconciler', () => {
    const prev = process.env.WT_RECONCILER_BIN;
    try {
      delete process.env.WT_RECONCILER_BIN;
      const client = new AnimeReconcilerClient();
      expect(client.binaryPath()).toBe('/usr/local/bin/anime-reconciler');

      process.env.WT_RECONCILER_BIN = '/custom/bin/reconciler';
      expect(client.binaryPath()).toBe('/custom/bin/reconciler');
    } finally {
      if (prev === undefined) delete process.env.WT_RECONCILER_BIN;
      else process.env.WT_RECONCILER_BIN = prev;
    }
  });
});
