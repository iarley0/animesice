/** Pure helpers for Community Lists ("Listas") and public profile Discord display. */

export interface MosaicSource {
  mosaicCovers?: string[] | null;
  items?: ReadonlyArray<{ anime?: { coverImage?: string | null } | null }>;
}

/**
 * Returns up to 4 non-empty cover URLs for a list mosaic.
 * Prefers Sprint 2A `mosaicCovers` when provided, otherwise derives from `items`.
 */
export function getListMosaicCovers(list: MosaicSource): string[] {
  const fromApi = (list.mosaicCovers ?? []).filter(
    (url): url is string => typeof url === "string" && url.trim().length > 0,
  );
  if (fromApi.length > 0) return fromApi.slice(0, 4);

  const covers: string[] = [];
  for (const item of list.items ?? []) {
    const cover = item.anime?.coverImage;
    if (typeof cover === "string" && cover.trim().length > 0) {
      covers.push(cover);
      if (covers.length >= 4) break;
    }
  }
  return covers;
}

/** Moves an item id from `fromIndex` to `toIndex` without mutating the input array. */
export function moveItemId(
  ids: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= ids.length ||
    toIndex >= ids.length ||
    fromIndex === toIndex
  ) {
    return [...ids];
  }
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** Prefers Sprint 2A authoritative count when present, otherwise applies safe ±1 delta. */
export function resolveToggleCount(
  current: number,
  isNowActive: boolean,
  serverCount?: number,
): number {
  if (typeof serverCount === "number" && Number.isFinite(serverCount)) {
    return Math.max(0, serverCount);
  }
  return Math.max(0, current + (isNowActive ? 1 : -1));
}

export function formatPtCount(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Only shows Discord when owner did not disable `showDiscord` and has public data. */
export function shouldShowDiscord(profile: {
  showDiscord?: boolean;
  discordUserId?: string | null;
  discordUsername?: string | null;
}): boolean {
  if (profile.showDiscord === false) return false;
  const hasUsername = Boolean(profile.discordUsername?.trim());
  const hasId = Boolean(profile.discordUserId?.trim());
  return hasUsername || hasId;
}
