import { request } from "@/lib/api";

export type ArchiveComic = {
  id: string;
  identifier: string;
  title: string;
  subtitle: string;
  synopsis: string;
  sourceLabel: string;
  enabled: boolean;
  sort: number;
  detailsUrl: string;
  embedUrl: string;
};

export function fetchArchiveComics(query?: string): Promise<ArchiveComic[]> {
  const q = query?.trim();
  const suffix = q ? `?q=${encodeURIComponent(q)}` : "";
  return request<ArchiveComic[]>(`/mangas/archive${suffix}`);
}

export function fetchArchiveComic(identifier: string): Promise<ArchiveComic> {
  return request<ArchiveComic>(
    `/mangas/archive/${encodeURIComponent(identifier)}`,
  );
}
