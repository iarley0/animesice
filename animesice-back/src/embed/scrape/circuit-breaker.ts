/**
 * Circuit breaker por domínio com suporte a Redis (e store em memória para testes).
 *
 * Parâmetros aprovados (item 34):
 * - threshold: 5 falhas consecutivas
 * - cooldown: 15 minutos
 * - half-open: single probe (apenas 1 requisição de sonda por vez)
 * - rate-limit jitter: +/-20%
 */

export type CircuitState = 'closed' | 'open' | 'half-open';

export const CIRCUIT_FAILURE_THRESHOLD = 5;
export const CIRCUIT_COOLDOWN_MS = 15 * 60 * 1000; // 15m

export interface CircuitSnapshot {
  state: CircuitState;
  failures: number;
  openedAt: number | null;
  probeInFlight: boolean;
}

export interface CircuitStore {
  get(domain: string): Promise<CircuitSnapshot | null>;
  set(domain: string, snapshot: CircuitSnapshot): Promise<void>;
}

/** Aplica jitter +/-20% a um delay de rate limit em ms. */
export function applyRateLimitJitter(
  baseMs: number,
  randomFn: () => number = Math.random,
): number {
  const factor = 0.8 + randomFn() * 0.4; // [0.8, 1.2]
  return Math.max(0, Math.round(baseMs * factor));
}

export class InMemoryCircuitStore implements CircuitStore {
  private readonly data = new Map<string, CircuitSnapshot>();

  get(domain: string): Promise<CircuitSnapshot | null> {
    return Promise.resolve(this.data.get(domain.toLowerCase()) ?? null);
  }

  set(domain: string, snapshot: CircuitSnapshot): Promise<void> {
    this.data.set(domain.toLowerCase(), { ...snapshot });
    return Promise.resolve();
  }
}

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string,
    mode?: string,
    duration?: number,
  ): Promise<unknown>;
  eval?(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown>;
}

/**
 * Atomic Redis Lua script for half-open single-probe claim with lease TTL.
 * Returns 1 if the caller is allowed to proceed, 0 otherwise.
 */
export const ATOMIC_RECORD_FAILURE_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local threshold = tonumber(ARGV[2])
local cooldown = tonumber(ARGV[3])
local raw = redis.call('GET', key)
local snap = { state = 'closed', failures = 0, openedAt = cjson.null, probeInFlight = false }
if raw then
  local ok, parsed = pcall(cjson.decode, raw)
  if ok and parsed then snap = parsed end
end
if snap.state == 'open' then
  return 'open'
end
snap.failures = (snap.failures or 0) + 1
if snap.state == 'half-open' or snap.failures >= threshold then
  snap.state = 'open'
  snap.openedAt = now
  snap.probeInFlight = false
  redis.call('SET', key, cjson.encode(snap), 'PX', cooldown * 4)
  return 'open'
end
snap.state = 'closed'
snap.openedAt = cjson.null
snap.probeInFlight = false
redis.call('SET', key, cjson.encode(snap), 'PX', cooldown * 4)
return 'closed'
`;

export const ATOMIC_CLAIM_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local cooldown = tonumber(ARGV[2])
local leaseTtl = tonumber(ARGV[3])
local raw = redis.call('GET', key)
if not raw then
  return 1
end
local ok, snap = pcall(cjson.decode, raw)
if not ok or not snap then
  return 1
end
if snap.state == 'closed' then
  return 1
end
if snap.state == 'open' then
  if snap.openedAt and (now - snap.openedAt >= cooldown) then
    snap.state = 'half-open'
    snap.probeInFlight = true
    snap.probeLeaseUntil = now + leaseTtl
    redis.call('SET', key, cjson.encode(snap), 'PX', cooldown * 4)
    return 1
  end
  return 0
end
if snap.state == 'half-open' then
  if snap.probeInFlight and snap.probeLeaseUntil and snap.probeLeaseUntil > now then
    return 0
  end
  snap.probeInFlight = true
  snap.probeLeaseUntil = now + leaseTtl
  redis.call('SET', key, cjson.encode(snap), 'PX', cooldown * 4)
  return 1
end
return 1
`;

export class RedisCircuitStore implements CircuitStore {
  private readonly prefix: string;

  constructor(
    private readonly redis: RedisLike,
    prefix = 'scrape:circuit:',
  ) {
    this.prefix = prefix;
  }

  async get(domain: string): Promise<CircuitSnapshot | null> {
    const raw = await this.redis.get(`${this.prefix}${domain.toLowerCase()}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as CircuitSnapshot;
    } catch {
      return null;
    }
  }

  async set(domain: string, snapshot: CircuitSnapshot): Promise<void> {
    const key = `${this.prefix}${domain.toLowerCase()}`;
    await this.redis.set(
      key,
      JSON.stringify(snapshot),
      'PX',
      CIRCUIT_COOLDOWN_MS * 4,
    );
  }

  /**
   * Atomically claims execution permission via Redis Lua script when available.
   * Ensures at most one half-open probe proceeds concurrently within the lease TTL.
   */
  async claim(
    domain: string,
    now: number,
    cooldownMs: number,
    leaseTtlMs = 30_000,
  ): Promise<boolean | null> {
    if (!this.redis.eval) return null;
    const key = `${this.prefix}${domain.toLowerCase()}`;
    const result = await this.redis.eval(
      ATOMIC_CLAIM_LUA,
      1,
      key,
      now,
      cooldownMs,
      leaseTtlMs,
    );
    return Number(result) === 1;
  }

  /**
   * Atomically increments failure count and transitions closed->open or half-open->open
   * without renewing openedAt on in-flight failures while already OPEN.
   */
  async recordFailureAtomic(
    domain: string,
    now: number,
    threshold: number,
    cooldownMs: number,
  ): Promise<CircuitState | null> {
    if (!this.redis.eval) return null;
    const key = `${this.prefix}${domain.toLowerCase()}`;
    const result = await this.redis.eval(
      ATOMIC_RECORD_FAILURE_LUA,
      1,
      key,
      now,
      threshold,
      cooldownMs,
    );
    return result === 'open' ? 'open' : 'closed';
  }
}

export class DomainCircuitBreaker {
  constructor(
    private readonly store: CircuitStore,
    private readonly threshold = CIRCUIT_FAILURE_THRESHOLD,
    private readonly cooldownMs = CIRCUIT_COOLDOWN_MS,
  ) {}

  async getState(domain: string, now = Date.now()): Promise<CircuitState> {
    const snap = await this.store.get(domain);
    if (!snap) return 'closed';
    if (snap.state === 'open' && snap.openedAt !== null) {
      if (now - snap.openedAt >= this.cooldownMs) {
        return 'half-open';
      }
      return 'open';
    }
    return snap.state;
  }

  /** Verifica se uma requisição pode prosseguir (half-open permite apenas 1 probe). */
  async canExecute(domain: string, now = Date.now()): Promise<boolean> {
    if (this.store instanceof RedisCircuitStore) {
      const claimed = await this.store.claim(domain, now, this.cooldownMs);
      if (claimed !== null) return claimed;
    }

    const snap = await this.store.get(domain);
    if (!snap || snap.state === 'closed') return true;

    if (snap.state === 'open') {
      if (snap.openedAt !== null && now - snap.openedAt >= this.cooldownMs) {
        await this.store.set(domain, {
          state: 'half-open',
          failures: snap.failures,
          openedAt: snap.openedAt,
          probeInFlight: true,
        });
        return true;
      }
      return false;
    }

    // half-open: single probe
    if (snap.probeInFlight) return false;
    await this.store.set(domain, { ...snap, probeInFlight: true });
    return true;
  }

  async recordSuccess(domain: string): Promise<CircuitState> {
    await this.store.set(domain, {
      state: 'closed',
      failures: 0,
      openedAt: null,
      probeInFlight: false,
    });
    return 'closed';
  }

  async recordFailure(domain: string, now = Date.now()): Promise<CircuitState> {
    if (this.store instanceof RedisCircuitStore) {
      const atomic = await this.store.recordFailureAtomic(
        domain,
        now,
        this.threshold,
        this.cooldownMs,
      );
      if (atomic !== null) return atomic;
    }

    const snap = (await this.store.get(domain)) ?? {
      state: 'closed' as CircuitState,
      failures: 0,
      openedAt: null,
      probeInFlight: false,
    };

    if (snap.state === 'open') {
      // Do not renew openedAt for in-flight failures when already OPEN.
      return 'open';
    }

    if (snap.state === 'half-open') {
      await this.store.set(domain, {
        state: 'open',
        failures: snap.failures + 1,
        openedAt: now,
        probeInFlight: false,
      });
      return 'open';
    }

    const failures = snap.failures + 1;
    if (failures >= this.threshold) {
      await this.store.set(domain, {
        state: 'open',
        failures,
        openedAt: now,
        probeInFlight: false,
      });
      return 'open';
    }

    await this.store.set(domain, {
      state: 'closed',
      failures,
      openedAt: null,
      probeInFlight: false,
    });
    return 'closed';
  }
}
