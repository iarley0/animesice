import {
  audioCounterpartSlugCandidates,
  normalizeTitleForAudioPair,
  resolveAudioCounterpart,
} from '@/common/anime-slug';

describe('resolveAudioCounterpart', () => {
  it('pairs a unique LEGENDADO anime with its DUBLADO counterpart', () => {
    const leg = {
      id: 'leg-1',
      slug: 'naruto-shippuden',
      title: 'Naruto Shippuden',
      audio: 'LEGENDADO' as const,
      anilistId: 1735,
    };
    const dub = {
      id: 'dub-1',
      slug: 'naruto-shippuden-dublado',
      title: 'Naruto Shippuden Dublado',
      audio: 'DUBLADO' as const,
      anilistId: 1735,
    };

    expect(resolveAudioCounterpart(leg, [dub])).toEqual({
      slug: 'naruto-shippuden-dublado',
      title: 'Naruto Shippuden Dublado',
      audio: 'DUBLADO',
    });
  });

  it('pairs a unique DUBLADO anime with its LEGENDADO counterpart', () => {
    const dub = {
      id: 'dub-1',
      slug: 'one-piece-2nd-season-dublado',
      title: 'One Piece 2nd Season Dublado',
      audio: 'DUBLADO' as const,
      anilistId: 21,
    };
    const leg = {
      id: 'leg-1',
      slug: 'one-piece-2',
      title: 'One Piece Season 2',
      audio: 'LEGENDADO' as const,
      anilistId: null,
    };

    expect(resolveAudioCounterpart(dub, [leg])).toEqual({
      slug: 'one-piece-2',
      title: 'One Piece Season 2',
      audio: 'LEGENDADO',
    });
  });

  it('returns null when there are multiple matching candidates (ambiguous)', () => {
    const leg = {
      id: 'leg-1',
      slug: 'bleach',
      title: 'Bleach',
      audio: 'LEGENDADO' as const,
      anilistId: 269,
    };
    const dubA = {
      id: 'dub-1',
      slug: 'bleach-dublado',
      title: 'Bleach Dublado',
      audio: 'DUBLADO' as const,
      anilistId: null,
    };
    const dubB = {
      id: 'dub-2',
      slug: 'bleach-dublado-2',
      title: 'Bleach Dublado',
      audio: 'DUBLADO' as const,
      anilistId: null,
    };

    expect(resolveAudioCounterpart(leg, [dubA, dubB])).toBeNull();
  });

  it('returns null when external anilistId conflicts', () => {
    const leg = {
      id: 'leg-1',
      slug: 'hunter-x-hunter',
      title: 'Hunter x Hunter',
      audio: 'LEGENDADO' as const,
      anilistId: 136,
    };
    const dub = {
      id: 'dub-1',
      slug: 'hunter-x-hunter-dublado',
      title: 'Hunter x Hunter Dublado',
      audio: 'DUBLADO' as const,
      anilistId: 11061,
    };

    expect(resolveAudioCounterpart(leg, [dub])).toBeNull();
  });

  it('returns null for false-match titles or same audio', () => {
    const leg = {
      id: 'leg-1',
      slug: 'frieren',
      title: 'Frieren',
      audio: 'LEGENDADO' as const,
    };
    expect(
      resolveAudioCounterpart(leg, [
        {
          id: 'dub-1',
          slug: 'frieren-2-dublado',
          title: 'Frieren 2 Dublado',
          audio: 'DUBLADO',
        },
        {
          id: 'leg-2',
          slug: 'frieren-alt',
          title: 'Frieren',
          audio: 'LEGENDADO',
        },
      ]),
    ).toBeNull();
  });

  it('normalizes titles and builds counterpart slug candidates', () => {
    expect(normalizeTitleForAudioPair('Naruto Dublado')).toBe(
      normalizeTitleForAudioPair('Naruto'),
    );
    expect(
      audioCounterpartSlugCandidates('one-piece-2', 'LEGENDADO'),
    ).toContain('one-piece-2-dublado');
    expect(
      audioCounterpartSlugCandidates('one-piece-2-dublado', 'DUBLADO'),
    ).toContain('one-piece-2');
    expect(audioCounterpartSlugCandidates('no-suffix', 'DUBLADO')).toEqual([]);
  });
});
