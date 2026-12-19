import { buildLegacySetPlan } from './catalog-set-migration';

describe('buildLegacySetPlan', () => {
  it('keeps legacy groups separate, adds appearances and protects assigned values', () => {
    const plan = buildLegacySetPlan(
      [
        { id: 'anime-main', title: 'Uma Musume: Pretty Derby' },
        { id: 'anime-spin-off', title: 'Umayon' },
      ],
      [
        {
          id: 'card-teio',
          animeId: 'anime-main',
          animeTitle: 'Uma Musume: Pretty Derby',
          catalogTitle: 'Uma Musume: Pretty Derby',
          gachaSetId: 'manual-set',
          gachaSetAssignmentSource: 'MANUAL',
        },
        {
          id: 'card-other',
          animeId: null,
          animeTitle: 'Sem nome local',
          catalogTitle: null,
          gachaSetId: null,
          gachaSetAssignmentSource: 'LEGACY',
        },
      ],
      [
        {
          id: 'wish-1',
          userId: 'user-1',
          animeId: 'anime-main',
          animeTitle: null,
          gachaSetId: 'manual-set',
        },
        {
          id: 'wish-2',
          userId: 'user-2',
          animeId: 'anime-spin-off',
          animeTitle: null,
          gachaSetId: null,
        },
      ],
    );

    expect(plan.cardSetKeys.get('card-teio')).toBe('anime:anime-main');
    expect(plan.appearancePairs.has('card-teio\u0000anime-main')).toBe(true);
    expect(plan.targets.map((target) => target.legacyKey)).toContain(
      'anime:anime-spin-off',
    );
    expect(plan.targets.map((target) => target.legacyKey)).toContain(
      'orphan:Sem nome local',
    );
    expect(plan.cardSetKeys.has('card-other')).toBe(true);
    expect(plan.preservedCardAssignments).toEqual([
      { id: 'card-teio', gachaSetId: 'manual-set', source: 'MANUAL' },
    ]);
    expect(plan.preservedWishlists).toEqual(['wish-1']);
    expect(plan.wishlistSetKeys.has('wish-1')).toBe(false);
    expect(plan.wishlistCollisions).toEqual([]);
  });

  it('reports wishlist collisions instead of merging them', () => {
    const plan = buildLegacySetPlan(
      [{ id: 'anime-main', title: 'Uma Musume: Pretty Derby' }],
      [],
      [
        {
          id: 'wish-a',
          userId: 'user-1',
          animeId: 'anime-main',
          animeTitle: null,
          gachaSetId: null,
        },
        {
          id: 'wish-b',
          userId: 'user-1',
          animeId: 'anime-main',
          animeTitle: null,
          gachaSetId: null,
        },
      ],
    );

    expect(plan.wishlistCollisions).toEqual([
      { key: 'user-1\u0000anime:anime-main', ids: ['wish-a', 'wish-b'] },
    ]);
  });
});
