import { normalizeAnimeTitle } from '@/common/anime-title';

export function normalizeSeasonSlug(slug: string): string {
  return slug
    .replace(/-(\d+)(st|nd|rd|th)-season(?=-|$)/g, '-$1')
    .replace(/-season-(\d+)(?=-|$)/g, '-$1');
}

export function seasonSlugCandidates(slug: string): string[] {
  const normalized = normalizeSeasonSlug(slug);
  const numeric = normalized.match(/^(.*)-(\d+)(-dublado)?$/);
  const candidates = [normalized, slug];
  if (numeric) {
    const number = Number(numeric[2]);
    const ordinal =
      number % 100 >= 11 && number % 100 <= 13
        ? 'th'
        : number % 10 === 1
          ? 'st'
          : number % 10 === 2
            ? 'nd'
            : number % 10 === 3
              ? 'rd'
              : 'th';
    candidates.push(
      `${numeric[1]}-season-${numeric[2]}${numeric[3] ?? ''}`,
      `${numeric[1]}-${numeric[2]}${ordinal}-season${numeric[3] ?? ''}`,
    );
  }
  return [...new Set(candidates)];
}

export function hasConflictingExternalId(
  a: { anilistId?: number | null },
  b: { anilistId?: number | null },
): boolean {
  return (
    a.anilistId != null && b.anilistId != null && a.anilistId !== b.anilistId
  );
}

export function areEquivalentAnimeRecords(
  a: { title: string; anilistId?: number | null },
  b: { title: string; anilistId?: number | null },
): boolean {
  if (hasConflictingExternalId(a, b)) return false;
  if (a.anilistId != null && b.anilistId != null) return true;
  return normalizeAnimeTitle(a.title) === normalizeAnimeTitle(b.title);
}

export function preferSeasonRecord<
  T extends {
    slug?: string;
    title: string;
    anilistId: number | null;
    episodes?: unknown[];
  },
>(candidate: T, current: T, requestedSlug?: string): boolean {
  if (!areEquivalentAnimeRecords(candidate, current)) return false;

  const candidateHasAnilist = candidate.anilistId != null;
  const currentHasAnilist = current.anilistId != null;
  if (candidateHasAnilist !== currentHasAnilist) {
    return candidateHasAnilist;
  }

  const candidateEpisodes = candidate.episodes?.length ?? 0;
  const currentEpisodes = current.episodes?.length ?? 0;
  if (candidateEpisodes !== currentEpisodes) {
    return candidateEpisodes > currentEpisodes;
  }

  if (requestedSlug) {
    const candidateExact = candidate.slug === requestedSlug;
    const currentExact = current.slug === requestedSlug;
    if (candidateExact !== currentExact) {
      return candidateExact;
    }
  }

  return false;
}

export function selectSeasonRecord<
  T extends {
    slug: string;
    title: string;
    anilistId: number | null;
    episodes?: unknown[];
  },
>(matches: T[], requestedSlug: string): T | null {
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0] ?? null;

  const exactMatch = matches.find((m) => m.slug === requestedSlug);
  const distinctAnilistIds = new Set(
    matches.map((m) => m.anilistId).filter((id): id is number => id != null),
  );
  if (distinctAnilistIds.size > 1) {
    if (!exactMatch || exactMatch.anilistId == null) {
      return null;
    }
  }
  const seed = exactMatch ?? matches[0]!;
  return matches.reduce<T>(
    (current, candidate) =>
      candidate !== current &&
      preferSeasonRecord(candidate, current, requestedSlug)
        ? candidate
        : current,
    seed,
  );
}
