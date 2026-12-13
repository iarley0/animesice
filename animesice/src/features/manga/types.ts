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
  // Backend (detalhe/capítulo/admin) faz spread do registro Prisma, que tem
  // `publishedAt DateTime @default(now())`. Opcional porque mocks/fixtures
  // antigos podem omitir o campo.
  publishedAt?: string;
};
export type MangaProgress = {
  chapterId: string;
  page: number;
  completed: boolean;
  updatedAt: string;
  // Enriquece GET /me/mangas (F2): número/título do capítulo e total de
  // páginas habilitadas. Opcional: payloads antigos, mocks e o progresso de
  // visitante (localStorage) podem não trazer o campo.
  chapter?: {
    number: number;
    title: string;
    pageCount: number;
  };
};
export type MangaEntry = {
  manga: Manga;
  favorite: boolean;
  following: boolean;
  progress: MangaProgress[];
};
/** Item de `GET /api/mangas/latest-chapters` (feed de capítulos recentes). */
export type LatestChapter = {
  chapterId: string;
  number: number;
  title: string;
  language: string;
  pageCount: number;
  publishedAt: string;
  manga: {
    slug: string;
    title: string;
    coverUrl: string | null;
  };
};

export type MangaCatalog = {
  items: Manga[];
  total: number;
  page: number;
  pageSize: number;
  genres: string[];
  languages: string[];
};
