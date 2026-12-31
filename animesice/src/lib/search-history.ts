export const SEARCH_HISTORY_KEY = "animesice:recent-searches:v1";
export const MAX_RECENT_SEARCHES = 5;
export const MAX_AUTOCOMPLETE_RESULTS = 6;
const MAX_SEARCH_TERM_LENGTH = 100;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;
const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export interface SearchHistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AutocompleteAnimeItem {
  id: string;
  slug: string;
  title: string;
  coverImage: string | null;
  year: number | null;
  audio: "LEGENDADO" | "DUBLADO" | null;
  status: string | null;
}

function resolveStorage(
  storage?: SearchHistoryStorage,
): SearchHistoryStorage | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function normalizeTerm(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, MAX_SEARCH_TERM_LENGTH).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function deduplicateTerms(rawTerms: unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawTerms) {
    const term = normalizeTerm(raw);
    if (!term) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(term);
    if (result.length >= MAX_RECENT_SEARCHES) break;
  }

  return result;
}

function writeRecentSearches(
  terms: string[],
  target: SearchHistoryStorage,
): void {
  try {
    if (terms.length === 0) {
      target.removeItem(SEARCH_HISTORY_KEY);
    } else {
      target.setItem(SEARCH_HISTORY_KEY, JSON.stringify(terms));
    }
  } catch {
    /* ignore storage quota or access errors */
  }
}

export function readRecentSearches(
  storage?: SearchHistoryStorage,
): string[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return deduplicateTerms(parsed);
  } catch {
    return [];
  }
}

export function addRecentSearch(
  term: string,
  storage?: SearchHistoryStorage,
): string[] {
  const target = resolveStorage(storage);
  const current = readRecentSearches(storage);
  const normalized = normalizeTerm(term);
  if (!normalized || !target) return current;

  const key = normalized.toLowerCase();
  const next = [
    normalized,
    ...current.filter((item) => item.toLowerCase() !== key),
  ].slice(0, MAX_RECENT_SEARCHES);

  writeRecentSearches(next, target);
  return next;
}

export function removeRecentSearch(
  term: string,
  storage?: SearchHistoryStorage,
): string[] {
  const target = resolveStorage(storage);
  const current = readRecentSearches(storage);
  if (!target) return current;

  const normalized = normalizeTerm(term);
  if (!normalized) return current;

  const key = normalized.toLowerCase();
  const next = current.filter((item) => item.toLowerCase() !== key);
  writeRecentSearches(next, target);
  return next;
}

export function clearRecentSearches(storage?: SearchHistoryStorage): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.removeItem(SEARCH_HISTORY_KEY);
  } catch {
    /* ignore storage access errors */
  }
}

export function isEditableTarget(target: unknown): boolean {
  if (typeof target !== "object" || target === null) return false;
  const candidate = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
  };
  if (candidate.isContentEditable === true) return true;
  if (typeof candidate.tagName === "string") {
    return EDITABLE_TAGS.has(candidate.tagName.toUpperCase());
  }
  return false;
}

export function normalizeAutocompleteItems(
  raw: unknown,
  limit = MAX_AUTOCOMPLETE_RESULTS,
): AutocompleteAnimeItem[] {
  if (!Array.isArray(raw)) return [];
  const cap = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  if (cap === 0) return [];

  const seenSlugs = new Set<string>();
  const items: AutocompleteAnimeItem[] = [];

  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      continue;
    }
    const candidate = entry as Record<string, unknown>;

    if (typeof candidate.slug !== "string") continue;
    const slug = candidate.slug.trim();
    if (!SLUG_PATTERN.test(slug)) continue;

    const slugKey = slug.toLowerCase();
    if (seenSlugs.has(slugKey)) continue;

    if (typeof candidate.title !== "string") continue;
    const title = candidate.title.trim();
    if (!title) continue;

    const id =
      typeof candidate.id === "string" && candidate.id.trim().length > 0
        ? candidate.id.trim()
        : slug;

    const coverImage =
      typeof candidate.coverImage === "string" &&
      candidate.coverImage.trim().length > 0
        ? candidate.coverImage.trim()
        : null;

    const year =
      typeof candidate.year === "number" &&
      Number.isInteger(candidate.year) &&
      candidate.year > 0
        ? candidate.year
        : null;

    const audio =
      candidate.audio === "DUBLADO" || candidate.audio === "LEGENDADO"
        ? candidate.audio
        : null;

    const status =
      typeof candidate.status === "string" && candidate.status.trim().length > 0
        ? candidate.status.trim()
        : null;

    seenSlugs.add(slugKey);
    items.push({
      id,
      slug,
      title,
      coverImage,
      year,
      audio,
      status,
    });

    if (items.length >= cap) break;
  }

  return items;
}
