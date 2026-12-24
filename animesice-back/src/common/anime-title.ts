export function normalizeAnimeTitle(title: string | null | undefined): string {
  return (title ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(\d+)(?:st|nd|rd|th)[\s-]*season\b/g, '$1')
    .replace(/\bseason[\s-]*(\d+)\b/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function normalizeAliasTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function toApiAliasLocale(locale: string): string {
  if (locale === 'ptBR') return 'pt-BR';
  if (locale === 'jaLatn') return 'ja-Latn';
  return locale;
}
