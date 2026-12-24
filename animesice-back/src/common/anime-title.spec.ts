import {
  normalizeAliasTitle,
  normalizeAnimeTitle,
  toApiAliasLocale,
} from './anime-title';

describe('anime-title helpers', () => {
  describe('normalizeAnimeTitle', () => {
    it('handles null, undefined, and empty strings', () => {
      expect(normalizeAnimeTitle(null)).toBe('');
      expect(normalizeAnimeTitle(undefined)).toBe('');
      expect(normalizeAnimeTitle('')).toBe('');
    });

    it('removes diacritics, punctuation, and normalizes season markers', () => {
      expect(normalizeAnimeTitle('Ataque dos Titãs: 2nd Season!')).toBe(
        'ataquedostitas2',
      );
      expect(normalizeAnimeTitle('Boku no Hero - Season 3')).toBe(
        'bokunohero3',
      );
    });
  });

  describe('normalizeAliasTitle', () => {
    it('trims, lowercases, and collapses whitespace', () => {
      expect(normalizeAliasTitle('  Attack   on\tTitan  ')).toBe(
        'attack on titan',
      );
      expect(normalizeAliasTitle('  Ataque dos  Titãs ')).toBe(
        'ataque dos titãs',
      );
    });
  });

  describe('toApiAliasLocale', () => {
    it('maps Prisma enum locale strings to API BCP-47 tags', () => {
      expect(toApiAliasLocale('en')).toBe('en');
      expect(toApiAliasLocale('ptBR')).toBe('pt-BR');
      expect(toApiAliasLocale('jaLatn')).toBe('ja-Latn');
      expect(toApiAliasLocale('ja')).toBe('ja');
      expect(toApiAliasLocale('pt-BR')).toBe('pt-BR');
    });
  });
});
