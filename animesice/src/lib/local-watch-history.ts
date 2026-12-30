import type { ContinueWatchingItem } from "../types/index.ts";

export const LOCAL_WATCH_HISTORY_KEY = "animesice:guest-watch-history:v1";
export const LOCAL_WATCH_HISTORY_EVENT = "animesice:local-watch-history-changed";
export const LOCAL_WATCH_HISTORY_SYNCED_EVENT =
  "animesice:local-watch-history-synced";
export const MAX_LOCAL_WATCH_HISTORY = 12;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}

export interface LocalWatchHistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LocalWatchHistoryEntry {
  slug: string;
  title: string;
  coverImage: string | null;
  thumbnailUrl: string | null;
  episodeNumber: number;
  progress: number;
  duration: number;
  completed: boolean;
  updatedAt: string;
}

export interface UpsertLocalWatchHistoryInput {
  slug: string;
  title: string;
  coverImage?: string | null;
  thumbnailUrl?: string | null;
  episodeNumber: number;
  progress: number;
  duration: number;
  completed?: boolean;
  updatedAt?: string;
}

export type UpdateProgressFn = (
  slug: string,
  episodeNumber: number,
  progress: number,
  duration?: number,
  completed?: boolean,
) => Promise<unknown>;

export interface SyncLocalWatchHistoryResult {
  synced: number;
  failed: number;
}

let activeSyncPromise: Promise<SyncLocalWatchHistoryResult> | null = null;

function entryKey(slug: string, episodeNumber: number): string {
  return `${slug}:${episodeNumber}`;
}

function resolveStorage(
  storage?: LocalWatchHistoryStorage,
): LocalWatchHistoryStorage | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function emitEvent(eventName: string, storageWasInjected: boolean): void {
  if (storageWasInjected) return;
  if (
    typeof window === "undefined" ||
    typeof window.dispatchEvent !== "function"
  ) {
    return;
  }
  try {
    window.dispatchEvent(new Event(eventName));
  } catch {
    /* ignore event dispatch errors */
  }
}

function emitChangedEvent(storageWasInjected: boolean): void {
  emitEvent(LOCAL_WATCH_HISTORY_EVENT, storageWasInjected);
}

function normalizeNullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseEntry(raw: unknown): LocalWatchHistoryEntry | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const candidate = raw as Record<string, unknown>;

  if (typeof candidate.slug !== "string") return null;
  const slug = candidate.slug.trim();
  if (!isValidSlug(slug)) return null;

  if (
    typeof candidate.episodeNumber !== "number" ||
    !Number.isInteger(candidate.episodeNumber) ||
    candidate.episodeNumber < 1
  ) {
    return null;
  }

  if (
    typeof candidate.duration !== "number" ||
    !Number.isFinite(candidate.duration) ||
    candidate.duration <= 0
  ) {
    return null;
  }
  const duration = Math.floor(candidate.duration);
  if (duration <= 0) return null;

  if (
    typeof candidate.progress !== "number" ||
    !Number.isFinite(candidate.progress) ||
    candidate.progress < 0
  ) {
    return null;
  }
  const progress = Math.max(0, Math.min(Math.floor(candidate.progress), duration));

  if (
    typeof candidate.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(candidate.updatedAt))
  ) {
    return null;
  }

  const title =
    typeof candidate.title === "string" && candidate.title.trim().length > 0
      ? candidate.title.trim()
      : slug;

  return {
    slug,
    title,
    coverImage: normalizeNullableString(candidate.coverImage),
    thumbnailUrl: normalizeNullableString(candidate.thumbnailUrl),
    episodeNumber: candidate.episodeNumber,
    progress,
    duration,
    completed:
      typeof candidate.completed === "boolean" ? candidate.completed : false,
    updatedAt: candidate.updatedAt,
  };
}

function normalizeEntries(rawEntries: unknown[]): LocalWatchHistoryEntry[] {
  const byKey = new Map<string, LocalWatchHistoryEntry>();

  for (const raw of rawEntries) {
    const entry = parseEntry(raw);
    if (!entry) continue;
    const key = entryKey(entry.slug, entry.episodeNumber);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, entry);
      continue;
    }
    if (Date.parse(entry.updatedAt) >= Date.parse(existing.updatedAt)) {
      byKey.set(key, entry);
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, MAX_LOCAL_WATCH_HISTORY);
}

function writeEntries(
  entries: LocalWatchHistoryEntry[],
  target: LocalWatchHistoryStorage,
  storageWasInjected: boolean,
): void {
  try {
    if (entries.length === 0) {
      target.removeItem(LOCAL_WATCH_HISTORY_KEY);
    } else {
      target.setItem(LOCAL_WATCH_HISTORY_KEY, JSON.stringify(entries));
    }
    emitChangedEvent(storageWasInjected);
  } catch {
    /* ignore storage quota or access errors */
  }
}

export function readLocalWatchHistory(
  storage?: LocalWatchHistoryStorage,
): LocalWatchHistoryEntry[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(LOCAL_WATCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeEntries(parsed);
  } catch {
    return [];
  }
}

export function upsertLocalWatchHistory(
  input: UpsertLocalWatchHistoryInput,
  storage?: LocalWatchHistoryStorage,
): LocalWatchHistoryEntry[] {
  const target = resolveStorage(storage);
  const current = readLocalWatchHistory(storage);
  if (!target) return current;

  const slug = input.slug.trim();
  const duration = Number.isFinite(input.duration)
    ? Math.floor(input.duration)
    : 0;

  if (
    !isValidSlug(slug) ||
    !Number.isInteger(input.episodeNumber) ||
    input.episodeNumber < 1 ||
    duration <= 0
  ) {
    return current;
  }

  const rawProgress = Number.isFinite(input.progress) ? input.progress : 0;
  const progress = Math.max(0, Math.min(Math.floor(rawProgress), duration));
  const updatedAt =
    typeof input.updatedAt === "string" &&
    Number.isFinite(Date.parse(input.updatedAt))
      ? input.updatedAt
      : new Date().toISOString();

  const nextEntry: LocalWatchHistoryEntry = {
    slug,
    title: input.title.trim() || slug,
    coverImage: normalizeNullableString(input.coverImage),
    thumbnailUrl: normalizeNullableString(input.thumbnailUrl),
    episodeNumber: input.episodeNumber,
    progress,
    duration,
    completed: Boolean(input.completed),
    updatedAt,
  };

  const next = normalizeEntries([...current, nextEntry]);
  writeEntries(next, target, storage !== undefined);
  return next;
}

export function removeLocalWatchHistory(
  slug: string,
  episodeNumber: number,
  storage?: LocalWatchHistoryStorage,
): LocalWatchHistoryEntry[] {
  const target = resolveStorage(storage);
  const current = readLocalWatchHistory(storage);
  if (!target) return current;

  const normalizedSlug = slug.trim();
  const next = current.filter(
    (entry) =>
      !(entry.slug === normalizedSlug && entry.episodeNumber === episodeNumber),
  );
  writeEntries(next, target, storage !== undefined);
  return next;
}

export function clearLocalWatchHistory(
  storage?: LocalWatchHistoryStorage,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.removeItem(LOCAL_WATCH_HISTORY_KEY);
    emitChangedEvent(storage !== undefined);
  } catch {
    /* ignore storage errors */
  }
}

export function getLocalEpisodeProgress(
  slug: string,
  episodeNumber: number,
  storage?: LocalWatchHistoryStorage,
): LocalWatchHistoryEntry | null {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug || !Number.isInteger(episodeNumber) || episodeNumber < 1) {
    return null;
  }
  const entries = readLocalWatchHistory(storage);
  return (
    entries.find(
      (entry) =>
        entry.slug === normalizedSlug && entry.episodeNumber === episodeNumber,
    ) ?? null
  );
}

export function listLocalContinueWatching(
  storage?: LocalWatchHistoryStorage,
): LocalWatchHistoryEntry[] {
  return readLocalWatchHistory(storage)
    .filter((entry) => !entry.completed && entry.progress > 0)
    .slice(0, MAX_LOCAL_WATCH_HISTORY);
}

export function toContinueWatchingItem(
  entry: LocalWatchHistoryEntry,
): ContinueWatchingItem {
  const episodeId = `local:${entry.slug}:${entry.episodeNumber}`;
  return {
    episodeId,
    progress: entry.progress,
    duration: entry.duration,
    watchedAt: entry.updatedAt,
    completed: entry.completed,
    episode: {
      id: episodeId,
      number: entry.episodeNumber,
      title: null,
      thumbnailUrl: entry.thumbnailUrl ?? entry.coverImage,
      duration: null,
    },
    anime: {
      id: `local:${entry.slug}`,
      slug: entry.slug,
      title: entry.title,
      synopsis: null,
      coverImage: entry.coverImage,
      bannerImage: null,
      rating: null,
      ageRating: null,
      status: "",
      audio: "LEGENDADO",
      createdAt: entry.updatedAt,
      updatedAt: entry.updatedAt,
    },
  };
}

function getErrorStatusCode(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const status = (error as { statusCode: unknown }).statusCode;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
}

/**
 * Sincroniza o histórico local de visitante com o servidor do item mais antigo
 * para o mais recente (preservando a ordem de `watchedAt`).
 *
 * - Erros transitórios/rede (sem `statusCode` ou `statusCode` diferente de 404)
 *   mantêm a entrada no armazenamento local para tentativa posterior.
 * - Erros `401`/`403` interrompem o loop imediatamente preservando os itens
 *   ainda não enviados.
 * - Erros `404` descartam a entrada localmente (anime/episódio removido do
 *   catálogo) para evitar retries infinitos, mas contabilizam em `failed`.
 * - Envia `completed: true` apenas quando concluído explicitamente, permitindo
 *   que o backend aplique seu threshold padrão de conclusão (>=90%).
 * - Uma promise singleton evita execuções concorrentes duplicadas.
 */
export function syncLocalWatchHistoryToServer(
  updateProgress: UpdateProgressFn,
  storage?: LocalWatchHistoryStorage,
): Promise<SyncLocalWatchHistoryResult> {
  if (activeSyncPromise) return activeSyncPromise;

  const run = async (): Promise<SyncLocalWatchHistoryResult> => {
    const entries = readLocalWatchHistory(storage);
    if (entries.length === 0) {
      return { synced: 0, failed: 0 };
    }

    const ordered = [...entries].reverse();
    const removableUpdatedAt = new Map<string, string>();
    let synced = 0;
    let failed = 0;

    for (const entry of ordered) {
      const key = entryKey(entry.slug, entry.episodeNumber);
      try {
        await updateProgress(
          entry.slug,
          entry.episodeNumber,
          entry.progress,
          entry.duration,
          entry.completed ? true : undefined,
        );
        synced += 1;
        removableUpdatedAt.set(key, entry.updatedAt);
      } catch (error) {
        failed += 1;
        const statusCode = getErrorStatusCode(error);
        if (statusCode === 401 || statusCode === 403) {
          break;
        }
        if (statusCode === 404) {
          removableUpdatedAt.set(key, entry.updatedAt);
        }
      }
    }

    if (removableUpdatedAt.size > 0) {
      const current = readLocalWatchHistory(storage);
      const remaining = current.filter((entry) => {
        const key = entryKey(entry.slug, entry.episodeNumber);
        const targetUpdatedAt = removableUpdatedAt.get(key);
        return targetUpdatedAt === undefined || entry.updatedAt !== targetUpdatedAt;
      });

      if (remaining.length === 0) {
        clearLocalWatchHistory(storage);
      } else if (remaining.length !== current.length) {
        const target = resolveStorage(storage);
        if (target) {
          writeEntries(remaining, target, storage !== undefined);
        }
      }
    }

    if (synced > 0) {
      emitEvent(LOCAL_WATCH_HISTORY_SYNCED_EVENT, storage !== undefined);
    }

    return { synced, failed };
  };

  activeSyncPromise = run().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}
