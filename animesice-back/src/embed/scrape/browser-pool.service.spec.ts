import { BrowserPool } from './browser-pool.service';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

jest.mock('playwright', () => ({
  chromium: { launch: jest.fn() },
}));
jest.mock('node:fs', () => ({
  readFileSync: jest.fn(),
}));

const mockedLaunch = chromium.launch as jest.Mock;
const mockedReadFileSync = readFileSync as jest.Mock;

function mockCgroupMemory(current: number, max: number): void {
  mockedReadFileSync.mockImplementation((path: string) => {
    if (path === '/proc/self/cgroup') return '0::/system.slice/test.scope\n';
    if (path.endsWith('memory.current')) return `${current}\n`;
    if (path.endsWith('memory.max')) return `${max}\n`;
    throw new Error(`unexpected read: ${path}`);
  });
}

function makeBrowser(overrides: Record<string, any> = {}) {
  return {
    isConnected: jest.fn(() => true),
    close: jest.fn(async () => undefined),
    newContext: jest.fn(async () => makeContext()),
    ...overrides,
  };
}

function makeContext(overrides: Record<string, any> = {}) {
  return {
    close: jest.fn(async () => undefined),
    ...overrides,
  };
}

describe('BrowserPool', () => {
  it('passa proxy autenticado e NO_PROXY ao Chromium', async () => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      HTTPS_PROXY: 'http://test:pass%40word@proxy.test:3128',
      NO_PROXY: 'localhost,127.0.0.1,::1,*.local',
    });
    const pool = new BrowserPool();
    mockedLaunch.mockResolvedValue(makeBrowser());
    try {
      await pool.acquireContext('proxy');
      expect(mockedLaunch).toHaveBeenCalledWith(
        expect.objectContaining({
          proxy: {
            server: 'http://proxy.test:3128',
            username: 'test',
            password: 'pass@word',
            bypass: 'localhost,127.0.0.1,[::1],*.local',
          },
        }),
      );
    } finally {
      await pool.onModuleDestroy();
      env.restore();
    }
  });

  beforeEach(() => {
    mockedLaunch.mockReset();
    mockedReadFileSync.mockReset();
    mockCgroupMemory(100, 1000);
  });

  function build() {
    const pool = new BrowserPool();
    return { pool };
  }

  it('inicia o browser no primeiro acquire e retorna release', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();

    const acquired = await pool.acquireContext('test');
    expect(mockedLaunch).toHaveBeenCalled();
    expect(browser.newContext).toHaveBeenCalled();
    expect(acquired.browser).toBe(browser);
    await acquired.release();
    await acquired.release();
    expect(pool.getStats().activeContexts).toBe(0);
    await pool.onModuleDestroy();
  });

  it('reusa browser conectado sem relançar', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();

    await pool.acquireContext('a');
    mockedLaunch.mockClear();
    await pool.acquireContext('b');
    expect(mockedLaunch).not.toHaveBeenCalled();
    await pool.onModuleDestroy();
  });

  it('getStats reflete contextos ativos e ociosos', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();
    expect(pool.getStats()).toEqual({
      browserAlive: false,
      idleContexts: 0,
      activeContexts: 0,
    });
    const acquired = await pool.acquireContext('x');
    expect(pool.getStats().activeContexts).toBe(1);
    await acquired.release();
    expect(pool.getStats().activeContexts).toBe(0);
    await pool.onModuleDestroy();
  });

  it('tracks concurrent contexts with the same label and timestamp', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    const { pool } = build();
    mockedLaunch.mockResolvedValue(makeBrowser());
    try {
      const first = await pool.acquireContext('same');
      const second = await pool.acquireContext('same');

      expect(pool.getStats().activeContexts).toBe(2);
      await first.release();
      expect(pool.getStats().activeContexts).toBe(1);
      await pool.onModuleDestroy();
      expect(second.context.close).toHaveBeenCalledTimes(1);
    } finally {
      clock.mockRestore();
      await pool.onModuleDestroy();
    }
  });

  it('onModuleInit agenda cleanup e onModuleDestroy fecha tudo', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();
    pool.onModuleInit();
    await pool.acquireContext('x');
    await pool.onModuleDestroy();
    expect(browser.close).toHaveBeenCalled();
  });

  it('restart respeita limite de tentativas', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();
    await pool.acquireContext('x');
    expect(await pool.restart()).toBe(true);
    (pool as any).restartAttempts = 5;
    expect(await pool.restart()).toBe(false);
    await pool.onModuleDestroy();
  }, 15000);

  it('restart retorna false quando ensureBrowser falha', async () => {
    const { pool } = build();
    mockedLaunch.mockRejectedValue(new Error('launch fail'));
    const ok = await pool.restart();
    expect(ok).toBe(false);
    await pool.onModuleDestroy();
  }, 15000);

  it('fecha browser antigo quando desconectado', async () => {
    const oldBrowser = makeBrowser();
    const newBrowser = makeBrowser();
    mockedLaunch
      .mockResolvedValueOnce(oldBrowser)
      .mockResolvedValue(newBrowser);
    const { pool } = build();
    await pool.acquireContext('a');
    oldBrowser.isConnected.mockReturnValue(false);
    await pool.acquireContext('b');
    expect(oldBrowser.close).toHaveBeenCalled();
    expect(mockedLaunch).toHaveBeenCalledTimes(2);
    await pool.onModuleDestroy();
  });

  it('cleanupIdle remove contextos ociosos expirados', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();
    await pool.acquireContext('a');
    const idleContext = makeContext();
    (pool as any).contexts.set('idle-old', {
      context: idleContext,
      lastUsedAt: Date.now() - 60_000,
      inUse: false,
    });
    (pool as any).contexts.set('idle-fresh', {
      context: makeContext(),
      lastUsedAt: Date.now(),
      inUse: false,
    });
    await (pool as any).cleanupIdle();
    expect((pool as any).contexts.has('idle-old')).toBe(false);
    expect((pool as any).contexts.has('idle-fresh')).toBe(true);
    expect(pool.getStats().idleContexts).toBe(1);
    await pool.onModuleDestroy();
  });

  it('recicla browser ocioso quando a memória do cgroup passa do limite', async () => {
    const first = makeBrowser();
    const second = makeBrowser();
    mockedLaunch.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    mockCgroupMemory(800, 1000);
    const { pool } = build();

    const acquired = await pool.acquireContext('a');
    await acquired.release();
    await (pool as any).cleanupIdle();

    expect(first.close).toHaveBeenCalledTimes(1);
    expect(mockedLaunch).toHaveBeenCalledTimes(2);
    expect(pool.getStats().browserAlive).toBe(true);
    await pool.onModuleDestroy();
  });

  it('recicla browser ocioso após muitos contextos mesmo com memória baixa', async () => {
    const first = makeBrowser();
    const second = makeBrowser();
    mockedLaunch.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const { pool } = build();

    const acquired = await pool.acquireContext('a');
    await acquired.release();
    (pool as any).contextsCreated = 200;
    await (pool as any).cleanupIdle();

    expect(first.close).toHaveBeenCalledTimes(1);
    expect(mockedLaunch).toHaveBeenCalledTimes(2);
    await pool.onModuleDestroy();
  });

  it('não recicla enquanto houver contexto ativo', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    mockCgroupMemory(900, 1000);
    const { pool } = build();

    await pool.acquireContext('a');
    await (pool as any).cleanupIdle();

    expect(browser.close).not.toHaveBeenCalled();
    expect(mockedLaunch).toHaveBeenCalledTimes(1);
    await pool.onModuleDestroy();
  });

  it('fecha contexto automaticamente quando AbortSignal dispara', async () => {
    const browser = makeBrowser();
    mockedLaunch.mockResolvedValue(browser);
    const { pool } = build();
    const controller = new AbortController();

    const acquired = await pool.acquireContext('abort-test', controller.signal);
    expect(pool.getStats().activeContexts).toBe(1);

    controller.abort(new Error('timeout'));
    await new Promise((r) => setImmediate(r));
    expect(acquired.context.close).toHaveBeenCalledTimes(1);
    expect(pool.getStats().activeContexts).toBe(0);

    await expect(
      pool.acquireContext('already-aborted', controller.signal),
    ).rejects.toThrow('timeout');
    await pool.onModuleDestroy();
  });

  it('respeita cooldown entre reciclagens', async () => {
    const first = makeBrowser();
    const second = makeBrowser();
    mockedLaunch.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    mockCgroupMemory(800, 1000);
    const { pool } = build();

    const acquired = await pool.acquireContext('a');
    await acquired.release();
    await (pool as any).cleanupIdle();
    await (pool as any).cleanupIdle();

    expect(mockedLaunch).toHaveBeenCalledTimes(2);
    await pool.onModuleDestroy();
  });
});
