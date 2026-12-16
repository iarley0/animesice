type SkipSegmentType = "op" | "ed";

interface SkipSegment {
  type: SkipSegmentType;
  start: number;
  end: number;
}

type MalLookupResult =
  | { status: "hit"; malId: number }
  | { status: "missing" }
  | { status: "error" };

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

const MAX_INT32 = 2_147_483_647;
const MAX_EPISODE = 100_000;
const MAX_DURATION = 86_400;
const UPSTREAM_TIMEOUT_MS = 4_000;

const MAL_HIT_TTL_MS = 24 * 60 * 60 * 1_000;
const MAL_MISSING_TTL_MS = 60 * 60 * 1_000;
const SKIP_HIT_TTL_MS = 60 * 60 * 1_000;
const SKIP_EMPTY_TTL_MS = 15 * 60 * 1_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const MAX_CACHE_ENTRIES = 1_000;
const MAX_RATE_ENTRIES = 2_000;

const NO_STORE_CACHE = "no-store";
const HIT_CACHE =
  "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";
const EMPTY_CACHE =
  "public, max-age=600, s-maxage=900, stale-while-revalidate=3600";

const malIdCache = new Map<
  number,
  CacheEntry<{ status: "hit"; malId: number } | { status: "missing" }>
>();
const skipTimesCache = new Map<string, CacheEntry<SkipSegment[]>>();
const rateLimitMap = new Map<string, RateEntry>();

function positiveInteger(
  params: URLSearchParams,
  name: string,
  max: number,
): number | null {
  const values = params.getAll(name);
  if (values.length !== 1 || !/^[1-9]\d*$/.test(values[0])) return null;
  const value = Number(values[0]);
  return Number.isSafeInteger(value) && value <= max ? value : null;
}

function getCache<K, V>(map: Map<K, CacheEntry<V>>, key: K, now: number): V | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (now >= entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCache<K, V>(
  map: Map<K, CacheEntry<V>>,
  key: K,
  value: V,
  ttlMs: number,
  maxEntries: number,
  now: number,
): void {
  if (map.size >= maxEntries) {
    for (const [k, entry] of map) {
      if (now >= entry.expiresAt) map.delete(k);
    }
  }
  while (map.size >= maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
  map.set(key, { value, expiresAt: now + ttlMs });
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

function checkRateLimit(request: Request, now: number): boolean {
  const key = clientKey(request);
  const existing = rateLimitMap.get(key);
  if (!existing || now >= existing.resetAt) {
    if (rateLimitMap.size >= MAX_RATE_ENTRIES) {
      for (const [k, entry] of rateLimitMap) {
        if (now >= entry.resetAt) rateLimitMap.delete(k);
      }
      while (rateLimitMap.size >= MAX_RATE_ENTRIES) {
        const oldest = rateLimitMap.keys().next().value;
        if (oldest === undefined) break;
        rateLimitMap.delete(oldest);
      }
    }
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  existing.count += 1;
  return existing.count <= RATE_LIMIT_MAX;
}

function jsonResponse(
  body: SkipSegment[],
  status: number,
  cacheControl: string,
): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": cacheControl },
  });
}

function sanitizeResults(raw: unknown, duration: number): SkipSegment[] {
  if (!Array.isArray(raw)) return [];
  const valid: SkipSegment[] = [];
  for (const result of raw) {
    if (!result || typeof result !== "object") continue;
    const rec = result as Record<string, unknown>;
    const type = rec.skipType;
    const interval = rec.interval;
    if (!interval || typeof interval !== "object") continue;
    const bounds = interval as Record<string, unknown>;
    const start = bounds.startTime;
    const end = bounds.endTime;
    if (
      (type === "op" || type === "ed") &&
      typeof start === "number" &&
      typeof end === "number" &&
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      start < end &&
      end <= duration
    ) {
      valid.push({ type, start, end });
    }
  }

  valid.sort((a, b) => a.start - b.start || a.end - b.end);

  const deduped: SkipSegment[] = [];
  const lastEndByType: Partial<Record<SkipSegmentType, number>> = {};
  for (const segment of valid) {
    const previousEnd = lastEndByType[segment.type];
    if (previousEnd !== undefined && segment.start < previousEnd) continue;
    deduped.push(segment);
    lastEndByType[segment.type] = segment.end;
  }
  return deduped;
}

async function resolveMalId(
  id: number,
  signal: AbortSignal,
): Promise<MalLookupResult> {
  const now = Date.now();
  const cached = getCache(malIdCache, id, now);
  if (cached) return cached;

  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: "query($id:Int!){Media(id:$id,type:ANIME){idMal}}",
      variables: { id },
    }),
    signal,
    cache: "no-store",
  });
  if (!response.ok) return { status: "error" };

  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object") return { status: "error" };
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.errors) && record.errors.length > 0) {
    return { status: "error" };
  }
  const data = record.data;
  if (!data || typeof data !== "object") return { status: "error" };
  const media = (data as Record<string, unknown>).Media;
  if (media === undefined) return { status: "error" };

  if (media === null) {
    setCache(
      malIdCache,
      id,
      { status: "missing" },
      MAL_MISSING_TTL_MS,
      MAX_CACHE_ENTRIES,
      now,
    );
    return { status: "missing" };
  }
  if (typeof media !== "object") return { status: "error" };

  const idMal = (media as Record<string, unknown>).idMal;
  if (idMal === null) {
    setCache(
      malIdCache,
      id,
      { status: "missing" },
      MAL_MISSING_TTL_MS,
      MAX_CACHE_ENTRIES,
      now,
    );
    return { status: "missing" };
  }
  if (
    typeof idMal === "number" &&
    Number.isSafeInteger(idMal) &&
    idMal > 0 &&
    idMal <= MAX_INT32
  ) {
    const hit: MalLookupResult = { status: "hit", malId: idMal };
    setCache(malIdCache, id, hit, MAL_HIT_TTL_MS, MAX_CACHE_ENTRIES, now);
    return hit;
  }
  return { status: "error" };
}

export async function handleSkipTimesRequest(
  request: Request,
): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const hasMal = searchParams.has("malId");
  const hasAnilist = searchParams.has("anilistId");
  if (hasMal === hasAnilist) return jsonResponse([], 400, NO_STORE_CACHE);

  const idKey = hasMal ? "malId" : "anilistId";
  const id = positiveInteger(searchParams, idKey, MAX_INT32);
  const episode = positiveInteger(searchParams, "episode", MAX_EPISODE);
  const duration = positiveInteger(searchParams, "duration", MAX_DURATION);
  if (!id || !episode || !duration) {
    return jsonResponse([], 400, NO_STORE_CACHE);
  }

  const now = Date.now();
  if (!checkRateLimit(request, now)) {
    return jsonResponse([], 429, NO_STORE_CACHE);
  }

  try {
    const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
    let malId: number;
    if (idKey === "malId") {
      malId = id;
    } else {
      const lookup = await resolveMalId(id, signal);
      if (lookup.status === "error") {
        return jsonResponse([], 200, NO_STORE_CACHE);
      }
      if (lookup.status === "missing") {
        return jsonResponse([], 200, EMPTY_CACHE);
      }
      malId = lookup.malId;
    }

    const cacheKey = `${malId}:${episode}:${duration}`;
    const cachedTimes = getCache(skipTimesCache, cacheKey, Date.now());
    if (cachedTimes !== null) {
      return jsonResponse(
        cachedTimes,
        200,
        cachedTimes.length > 0 ? HIT_CACHE : EMPTY_CACHE,
      );
    }

    const response = await fetch(
      `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?types=op&types=ed&episodeLength=${duration}`,
      { signal, cache: "no-store" },
    );
    if (response.status === 404) {
      setCache(
        skipTimesCache,
        cacheKey,
        [],
        SKIP_EMPTY_TTL_MS,
        MAX_CACHE_ENTRIES,
        Date.now(),
      );
      return jsonResponse([], 200, EMPTY_CACHE);
    }
    if (!response.ok) {
      return jsonResponse([], 200, NO_STORE_CACHE);
    }

    const data: unknown = await response.json();
    if (!data || typeof data !== "object") {
      return jsonResponse([], 200, NO_STORE_CACHE);
    }
    const payload = data as Record<string, unknown>;
    if (payload.found === false) {
      setCache(
        skipTimesCache,
        cacheKey,
        [],
        SKIP_EMPTY_TTL_MS,
        MAX_CACHE_ENTRIES,
        Date.now(),
      );
      return jsonResponse([], 200, EMPTY_CACHE);
    }
    if (payload.found !== true || !Array.isArray(payload.results)) {
      return jsonResponse([], 200, NO_STORE_CACHE);
    }

    const times = sanitizeResults(payload.results, duration);
    setCache(
      skipTimesCache,
      cacheKey,
      times,
      times.length > 0 ? SKIP_HIT_TTL_MS : SKIP_EMPTY_TTL_MS,
      MAX_CACHE_ENTRIES,
      Date.now(),
    );
    return jsonResponse(times, 200, times.length > 0 ? HIT_CACHE : EMPTY_CACHE);
  } catch {
    return jsonResponse([], 200, NO_STORE_CACHE);
  }
}

export function resetSkipTimesCachesForTest(): void {
  malIdCache.clear();
  skipTimesCache.clear();
  rateLimitMap.clear();
}
