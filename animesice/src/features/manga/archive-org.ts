export type ArchiveComic = {
  identifier: string;
  title: string;
  subtitle: string;
  synopsis: string;
  sourceLabel: string;
  detailsUrl: string;
  embedUrl: string;
};

export const ARCHIVE_COMICS: readonly ArchiveComic[] = [
  {
    identifier: "ordem-paranormal-o-segredo-na-floresta-parte-1",
    title: "Ordem Paranormal: O Segredo na Floresta — Parte 1",
    subtitle: "HQ externa via Internet Archive",
    synopsis:
      "Leitura integrada pelo visualizador oficial do Internet Archive, sem cópia ou hospedagem local do material.",
    sourceLabel: "Internet Archive",
    detailsUrl:
      "https://archive.org/details/ordem-paranormal-o-segredo-na-floresta-parte-1/page/n1/mode/2up",
    embedUrl:
      "https://archive.org/embed/ordem-paranormal-o-segredo-na-floresta-parte-1#page/n1/mode/2up",
  },
];

export function findArchiveComic(
  identifier: string,
): ArchiveComic | undefined {
  return ARCHIVE_COMICS.find((comic) => comic.identifier === identifier);
}

export function filterArchiveComics(query?: string): readonly ArchiveComic[] {
  const normalized = query?.trim().toLowerCase();
  if (!normalized) return ARCHIVE_COMICS;
  return ARCHIVE_COMICS.filter((comic) =>
    `${comic.title} ${comic.subtitle} ${comic.sourceLabel} ${comic.identifier}`
      .toLowerCase()
      .includes(normalized),
  );
}
