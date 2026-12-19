export type EpisodeUrlIdentityConflict = 'episode' | 'season';

const MAX_BARE_SEASON = 20;
const MAX_EXPLICIT_SEASON = 50;

const EPISODIO_COORD_RE = /(?:^|[-_/])episodio-(\d+)(?=$|[-_/.])/g;
const EPISODIO_STRIP_RE = /(?:^|[-_])episodio-\d+(?:$|[-_.].*)/;
const X_COORD_RE = /^(.*)-(\d+)x(\d+)$/;
const TRAILING_MODIFIER_RE =
  /(?:-(?:dublado|legendado)|-(?:part|cour|parte)-\d+)$/;
const EXPLICIT_SEASON_RES = [
  /-(\d+)(?:st|nd|rd|th)-season(?:-\d+)?$/,
  /-(\d+)-season(?:-\d+)?$/,
  /-season-(\d+)(?:-\d+)?$/,
] as const;
const BARE_TRAILING_INT_RE = /^(.+)-(\d+)$/;

/** Rejects explicit coordinate conflicts; unknown URL metadata remains allowed. */
export function episodeUrlIdentityConflict(
  url: string,
  animeSlug: string,
  episodeNumber: number,
  season?: number,
): EpisodeUrlIdentityConflict | null {
  const path = episodePath(url);
  const episodeCoordinates = [...path.matchAll(EPISODIO_COORD_RE)];
  const slug = path.split('/').at(-1) ?? '';
  const xCoordinate = parseXCoordinate(slug);

  if (
    episodeCoordinates.some((match) => Number(match[1]) !== episodeNumber) ||
    (xCoordinate !== null && xCoordinate.episode !== episodeNumber)
  ) {
    return 'episode';
  }

  const expectedSeason =
    franchiseSeason(animeSlug) ??
    (season !== undefined && season > 1 ? season : null);
  const foundSeason = sourceSeason(
    slug,
    episodeCoordinates.length > 0,
    xCoordinate,
  );
  return expectedSeason !== null &&
    foundSeason !== null &&
    expectedSeason !== foundSeason
    ? 'season'
    : null;
}

function parseXCoordinate(
  slug: string,
): { stem: string; season: number; episode: number } | null {
  const match = slug.match(X_COORD_RE);
  if (!match) return null;
  const seasonNum = Number(match[2]);
  const episodeNum = Number(match[3]);
  if (
    !Number.isSafeInteger(seasonNum) ||
    seasonNum < 1 ||
    seasonNum > MAX_EXPLICIT_SEASON ||
    !Number.isSafeInteger(episodeNum)
  ) {
    return null;
  }
  return { stem: match[1] ?? '', season: seasonNum, episode: episodeNum };
}

function episodePath(url: string): string {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    path = url.split(/[?#]/, 1)[0] ?? '';
  }
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep malformed escapes as unknown URL metadata.
  }
  return path.replace(/\/+$/, '').toLowerCase();
}

function stripTrailingModifiers(slug: string): string {
  let current = slug;
  while (TRAILING_MODIFIER_RE.test(current)) {
    current = current.replace(TRAILING_MODIFIER_RE, '');
  }
  return current;
}

function explicitSeason(slug: string): number | null {
  const cleaned = stripTrailingModifiers(slug);
  for (const marker of EXPLICIT_SEASON_RES) {
    const match = cleaned.match(marker);
    if (!match) continue;
    const value = Number(match[1]);
    if (
      Number.isSafeInteger(value) &&
      value >= 1 &&
      value <= MAX_EXPLICIT_SEASON
    ) {
      return value;
    }
    return null;
  }
  return null;
}

function bareSeason(slug: string, minSeason: number): number | null {
  const cleaned = stripTrailingModifiers(slug);
  const match = cleaned.match(BARE_TRAILING_INT_RE);
  if (!match) return null;
  const value = Number(match[2]);
  return Number.isSafeInteger(value) &&
    value >= minSeason &&
    value <= MAX_BARE_SEASON
    ? value
    : null;
}

function franchiseSeason(slug: string): number | null {
  const lower = slug.toLowerCase();
  const explicit = explicitSeason(lower);
  if (explicit !== null && explicit > 1) return explicit;
  return bareSeason(lower, 2);
}

function sourceSeason(
  slug: string,
  hasEpisodeMarker: boolean,
  xCoordinate: { stem: string; season: number; episode: number } | null,
): number | null {
  if (xCoordinate !== null) {
    if (xCoordinate.season === 1) {
      const stemSeason =
        explicitSeason(xCoordinate.stem) ?? bareSeason(xCoordinate.stem, 2);
      if (stemSeason !== null) return stemSeason;
    }
    return xCoordinate.season;
  }

  if (!hasEpisodeMarker) return null;
  const preEpisode = slug.replace(EPISODIO_STRIP_RE, '');
  const explicit = explicitSeason(preEpisode);
  if (explicit !== null) return explicit;

  const bare = bareSeason(preEpisode, 1);
  if (bare === 1) {
    const cleaned = stripTrailingModifiers(preEpisode);
    const innerStem = cleaned.replace(/-1$/, '');
    const innerSeason = explicitSeason(innerStem) ?? bareSeason(innerStem, 2);
    if (innerSeason !== null) return innerSeason;
  }
  return bare;
}
