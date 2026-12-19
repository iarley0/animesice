import fixtures from './episode-identity.fixtures.json';
import {
  episodeUrlIdentityConflict,
  type EpisodeUrlIdentityConflict,
} from './episode-identity';

type CaseRow = [
  string,
  EpisodeUrlIdentityConflict | null,
  string,
  string,
  number,
  number | null,
];

const cases: CaseRow[] = fixtures.map((fixture) => [
  fixture.name,
  fixture.expected as EpisodeUrlIdentityConflict | null,
  fixture.url,
  fixture.animeSlug,
  fixture.episodeNumber,
  fixture.season,
]);

describe('episodeUrlIdentityConflict', () => {
  it.each(cases)(
    '%s -> %s',
    (_name, expected, url, animeSlug, episodeNumber, season) => {
      expect(
        episodeUrlIdentityConflict(
          url,
          animeSlug,
          episodeNumber,
          season ?? undefined,
        ),
      ).toBe(expected);
    },
  );
});
