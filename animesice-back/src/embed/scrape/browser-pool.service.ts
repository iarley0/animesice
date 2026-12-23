import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import { playwrightProxy } from '@/common/outbound-proxy';

const UA_DESKTOP =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const IDLE_CONTEXT_TTL_MS = 30_000;
const BROWSER_RESTART_DELAY_MS = 2_000;
const MAX_RESTART_ATTEMPTS = 5;
/** Reciclagem próativa: Chromium retém RSS mesmo após fechar todos os contextos. */
const RECYCLE_MEMORY_RATIO = 0.7;
const RECYCLE_MAX_CONTEXTS = 200;
const RECYCLE_COOLDOWN_MS = 60_000;

/** Fração da memória do cgroup (v2) em uso, ou null fora de container. */
function cgroupMemoryRatio(): number | null {
  try {
    const cgroup = readFileSync('/proc/self/cgroup', 'utf8');
    const v2 = cgroup.split('\n').find((line) => line.startsWith('0::'));
    if (!v2) return null;
    const dir = join('/sys/fs/cgroup', v2.slice(3));
    const current = Number(readFileSync(join(dir, 'memory.current'), 'utf8'));
    const max = Number(readFileSync(join(dir, 'memory.max'), 'utf8'));
    if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) {
      return null;
    }
    return current / max;
  } catch {
    return null;
  }
}

interface ManagedContext {
  context: BrowserContext;
  lastUsedAt: number;
  inUse: boolean;
}

@Injectable()
export class BrowserPool implements OnModuleInit, OnModuleDestroy {
  private browser: Browser | null = null;
  private readonly contexts = new Map<symbol, ManagedContext>();
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private restartAttempts = 0;
  private starting = false;
  private recycling = false;
  private contextsCreated = 0;
  private lastRecycleAt = 0;

  onModuleInit(): void {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises -- cleanup is fire-and-forget
    this.cleanupTimer = setInterval(() => this.cleanupIdle(), 10_000);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    await this.closeAll();
  }

  private async ensureBrowser(): Promise<Browser> {
    if (this.browser && this.browser.isConnected()) return this.browser;
    if (this.starting) {
      while (this.starting) await new Promise((r) => setTimeout(r, 100));
      if (this.browser && this.browser.isConnected()) return this.browser;
    }
    return this.startBrowser();
  }

  private async startBrowser(): Promise<Browser> {
    this.starting = true;
    try {
      if (this.browser) {
        await this.browser.close().catch(() => undefined);
        this.browser = null;
      }
      this.browser = await chromium.launch({
        proxy: playwrightProxy(),
        headless: true,
        chromiumSandbox: false,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      });
      this.restartAttempts = 0;
      this.contextsCreated = 0;
      console.error('[BROWSER-POOL] Chromium started');
      return this.browser;
    } finally {
      this.starting = false;
    }
  }

  async acquireContext(
    label: string,
    signal?: AbortSignal,
  ): Promise<{
    browser: Browser;
    context: BrowserContext;
    release: () => Promise<void>;
  }> {
    if (signal?.aborted) {
      throw signal.reason instanceof Error
        ? signal.reason
        : new Error(`acquireContext(${label}) aborted`);
    }
    const browser = await this.ensureBrowser();

    const context = await browser.newContext({
      userAgent: UA_DESKTOP,
      locale: 'pt-BR',
      viewport: { width: 1366, height: 768 },
    });

    const entry: ManagedContext = {
      context,
      lastUsedAt: Date.now(),
      inUse: true,
    };
    const key = Symbol(label);
    this.contexts.set(key, entry);
    this.contextsCreated += 1;

    let released = false;
    const onAbort = () => {
      void release();
    };
    const release = async () => {
      if (released) return;
      released = true;
      signal?.removeEventListener('abort', onAbort);
      entry.inUse = false;
      entry.lastUsedAt = Date.now();
      await context.close().catch(() => undefined);
      this.contexts.delete(key);
    };

    if (signal) {
      if (signal.aborted) {
        await release();
        throw signal.reason instanceof Error
          ? signal.reason
          : new Error(`acquireContext(${label}) aborted`);
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    return { browser, context, release };
  }

  private async cleanupIdle(): Promise<void> {
    const now = Date.now();
    for (const [key, entry] of this.contexts) {
      if (!entry.inUse && now - entry.lastUsedAt > IDLE_CONTEXT_TTL_MS) {
        await entry.context.close().catch(() => undefined);
        this.contexts.delete(key);
      }
    }

    // Só recicla quando não há extração em andamento: matar o browser no meio
    // de um scrape cancelaria a requisição do usuário. Antes do cgroup OOM-killer
    // derrubar o container inteiro, trocamos apenas o processo Chromium.
    if (
      this.recycling ||
      this.contexts.size > 0 ||
      !this.browser?.isConnected() ||
      now - this.lastRecycleAt < RECYCLE_COOLDOWN_MS
    ) {
      return;
    }

    const ratio = cgroupMemoryRatio();
    const reason =
      ratio !== null && ratio >= RECYCLE_MEMORY_RATIO
        ? 'memory'
        : this.contextsCreated >= RECYCLE_MAX_CONTEXTS
          ? 'contexts'
          : null;
    if (!reason) return;

    this.recycling = true;
    this.lastRecycleAt = now;
    console.error(
      `[BROWSER-POOL] recycling (reason=${reason}, memoryRatio=${ratio?.toFixed(2) ?? 'n/a'}, contexts=${this.contextsCreated})`,
    );
    try {
      await this.closeAll();
      await this.startBrowser();
    } catch (err) {
      console.error(
        `[BROWSER-POOL] recycle falhou: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.recycling = false;
    }
  }

  private async closeAll(): Promise<void> {
    for (const [, entry] of this.contexts) {
      await entry.context.close().catch(() => undefined);
    }
    this.contexts.clear();
    if (this.browser) {
      await this.browser.close().catch(() => undefined);
      this.browser = null;
    }
  }

  async restart(): Promise<boolean> {
    if (this.restartAttempts >= MAX_RESTART_ATTEMPTS) {
      console.error('[BROWSER-POOL] max restart attempts reached');
      return false;
    }
    this.restartAttempts++;
    console.error(
      `[BROWSER-POOL] restarting (attempt ${this.restartAttempts}/${MAX_RESTART_ATTEMPTS})`,
    );
    await this.closeAll();
    await new Promise((r) => setTimeout(r, BROWSER_RESTART_DELAY_MS));
    try {
      await this.ensureBrowser();
      return true;
    } catch {
      return false;
    }
  }

  getStats(): {
    browserAlive: boolean;
    idleContexts: number;
    activeContexts: number;
  } {
    let idle = 0;
    let active = 0;
    for (const [, entry] of this.contexts) {
      if (entry.inUse) active++;
      else idle++;
    }
    return {
      browserAlive: this.browser?.isConnected() ?? false,
      idleContexts: idle,
      activeContexts: active,
    };
  }
}
