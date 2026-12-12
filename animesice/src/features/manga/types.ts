export type Manga = {
  slug: string;
  title: string;
  alternativeTitles: string[];
  synopsis: string;
  author: string | null;
  artist: string | null;
  genres: string[];
  languages: string[];
  status: "ONGOING" | "COMPLETED" | "HIATUS" | "CANCELLED";
  coverUrl: string | null;
  updatedAt: string;
  credits: string | null;
  sourceUrl: string | null;
  license: string | null;
};

export type Chapter = {
  id: string;
  number: number;
  title: string;
  language: string;
  pageCount: number;
};
export type MangaProgress = {
  chapterId: string;
  page: number;
  completed: boolean;
  updatedAt: string;
};
export type MangaEntry = {
  manga: Manga;
  favorite: boolean;
  following: boolean;
  progress: MangaProgress[];
};
export type MangaCatalog = {
  items: Manga[];
  total: number;
  page: number;
  pageSize: number;
  genres: string[];
  languages: string[];
};
