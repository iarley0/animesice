import type { ArchiveComic } from '@prisma/client';

export const DEFAULT_ARCHIVE_SUBTITLE = 'HQ externa via Internet Archive';
export const DEFAULT_ARCHIVE_SOURCE_LABEL = 'Internet Archive';

export const ARCHIVE_IDENTIFIER_REGEX =
  /^(?!.*\.\.)[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/;

export function isValidArchiveIdentifier(identifier: string): boolean {
  return ARCHIVE_IDENTIFIER_REGEX.test(identifier);
}

export function deriveArchiveComicUrls(identifier: string): {
  detailsUrl: string;
  embedUrl: string;
} {
  const encoded = encodeURIComponent(identifier);
  return {
    detailsUrl: `https://archive.org/details/${encoded}/page/n1/mode/2up`,
    embedUrl: `https://archive.org/embed/${encoded}#page/n1/mode/2up`,
  };
}

export type SerializedArchiveComic = ArchiveComic & {
  detailsUrl: string;
  embedUrl: string;
};

export function serializeArchiveComic(
  row: ArchiveComic,
): SerializedArchiveComic {
  return {
    ...row,
    ...deriveArchiveComicUrls(row.identifier),
  };
}
