import {
  buildDuplicateReport,
  type DuplicateAnimeRow,
} from '../../scripts/reconcile-duplicate-animes';

function makeRow(
  overrides: Partial<DuplicateAnimeRow> & { id: string; title: string },
): DuplicateAnimeRow {
  return {
    slug: overrides.id,
    audio: 'SUB',
    anilistId: null,
    malId: null,
    format: 'TV',
    year: 2024,
    published: true,
    episodeCount: 12,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('reconcile-duplicate-animes buildDuplicateReport', () => {
  it('returns empty array when there are no duplicates', () => {
    const rows = [
      makeRow({ id: 'a1', title: 'Frieren' }),
      makeRow({ id: 'a2', title: 'Dungeon Meshi' }),
    ];
    expect(buildDuplicateReport(rows)).toEqual([]);
  });

  it('selects published anime with anilistId and more episodes as canonical', () => {
    const rows = [
      makeRow({
        id: 'dup-unpub',
        title: 'Solo Leveling',
        published: false,
        episodeCount: 5,
      }),
      makeRow({
        id: 'canon',
        title: 'Solo Leveling!',
        published: true,
        anilistId: 151807,
        episodeCount: 12,
      }),
    ];
    const report = buildDuplicateReport(rows);
    expect(report).toHaveLength(1);
    expect(report[0]?.action).toBe('AUTO_MERGE');
    expect(report[0]?.canonicalId).toBe('canon');
    expect(report[0]?.duplicateIds).toEqual(['dup-unpub']);
    expect(report[0]?.reason).toBe('single_anilist_identity');
  });

  it('marks group SKIP_ALREADY_RECONCILED when duplicates are unpublished and empty', () => {
    const rows = [
      makeRow({
        id: 'canon',
        title: 'One Piece',
        published: true,
        episodeCount: 1000,
      }),
      makeRow({
        id: 'dup',
        title: 'One Piece',
        published: false,
        episodeCount: 0,
      }),
    ];
    const report = buildDuplicateReport(rows);
    expect(report).toHaveLength(1);
    expect(report[0]?.action).toBe('SKIP_ALREADY_RECONCILED');
    expect(report[0]?.canonicalId).toBe('canon');
    expect(report[0]?.duplicateIds).toEqual(['dup']);
  });

  it('marks conflicting anilistId as REPORT_ONLY_CONFLICT', () => {
    const rows = [
      makeRow({ id: 'a1', title: 'Bleach', anilistId: 269 }),
      makeRow({ id: 'a2', title: 'Bleach', anilistId: 116674 }),
    ];
    const report = buildDuplicateReport(rows);
    expect(report[0]?.action).toBe('REPORT_ONLY_CONFLICT');
    expect(report[0]?.reason).toBe('conflicting_anilist_ids');
    expect(report[0]?.canonicalId).toBeNull();
  });

  it('marks conflicting malId as REPORT_ONLY_CONFLICT', () => {
    const rows = [
      makeRow({ id: 'a1', title: 'Naruto', malId: 20 }),
      makeRow({ id: 'a2', title: 'Naruto', malId: 1735 }),
    ];
    const report = buildDuplicateReport(rows);
    expect(report[0]?.action).toBe('REPORT_ONLY_CONFLICT');
    expect(report[0]?.reason).toBe('conflicting_mal_ids');
  });

  it('marks conflicting format as REPORT_ONLY_CONFLICT', () => {
    const rows = [
      makeRow({ id: 'a1', title: 'Attack on Titan', format: 'TV' }),
      makeRow({ id: 'a2', title: 'Attack on Titan', format: 'MOVIE' }),
    ];
    const report = buildDuplicateReport(rows);
    expect(report[0]?.action).toBe('REPORT_ONLY_CONFLICT');
    expect(report[0]?.reason).toBe('conflicting_formats');
  });

  it('marks conflicting year as REPORT_ONLY_CONFLICT', () => {
    const rows = [
      makeRow({ id: 'a1', title: 'Hunter x Hunter', year: 1999 }),
      makeRow({ id: 'a2', title: 'Hunter x Hunter', year: 2011 }),
    ];
    const report = buildDuplicateReport(rows);
    expect(report[0]?.action).toBe('REPORT_ONLY_CONFLICT');
    expect(report[0]?.reason).toBe('conflicting_years');
  });

  it('does not group different audio tracks together', () => {
    const rows = [
      makeRow({ id: 'sub', title: 'Dandadan', audio: 'SUB' }),
      makeRow({ id: 'dub', title: 'Dandadan', audio: 'DUB' }),
    ];
    expect(buildDuplicateReport(rows)).toEqual([]);
  });
});
