import { API_URL } from "@/lib/api";
import type {
  LatestChapter,
  Manga,
  MangaEntry,
  MangaProgress,
} from "./types";

export const MANGA_GUEST_KEY = "animesice:manga:guest";
export const MANGA_PLACEHOLDER_COVER = "/images/manga-placeholder.svg";

const STATUS_LABELS: Record<Manga["status"], string> = {
  ONGOING: "Em andamento",
  COMPLETED: "Concluído",
  HIATUS: "Em hiato",
  CANCELLED: "Cancelado",
};

/** Rótulo único de status da obra — fonte única para catálogo, detalhe e cards. */
export function mangaStatusLabel(status: Manga["status"]): string {
  return STATUS_LABELS[status] ?? status;
}

/**
 * URL de capa resolvida — mesma convenção que já vivia inline no catálogo
 * e no detalhe: caminho relativo ganha a origem da API (sem o sufixo `/api`);
 * URL absoluta passa direto; ausência cai no placeholder do catálogo.
 */
export function mangaCoverUrl(coverUrl: string | null | undefined): string {
  if (!coverUrl) return MANGA_PLACEHOLDER_COVER;
  return coverUrl.startsWith("/")
    ? `${API_URL.replace(/\/api$/, "")}${coverUrl}`
    : coverUrl;
}

/** Validação estrutural de uma entrada da biblioteca (conta ou visitante). */
export function isMangaEntry(value: unknown): value is MangaEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<MangaEntry>;
  return (
    !!row.manga &&
    typeof row.manga.slug === "string" &&
    typeof row.manga.title === "string" &&
    Array.isArray(row.progress) &&
    typeof row.favorite === "boolean" &&
    typeof row.following === "boolean"
  );
}

/** Biblioteca do visitante, salva em localStorage (`animesice:manga:guest`). */
export function readGuestMangaEntries(): MangaEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(MANGA_GUEST_KEY) || "[]",
    );
    return Array.isArray(value) ? value.filter(isMangaEntry) : [];
  } catch {
    return [];
  }
}

/**
 * Janela do selo NOVO no card de capítulo: publicado há menos de 7 dias.
 * Regra única (`isNewMangaChapter`) para card, seção e testes não divergirem.
 */
export const MANGA_NEW_CHAPTER_DAYS = 7;
const NEW_WINDOW_MS = MANGA_NEW_CHAPTER_DAYS * 24 * 60 * 60 * 1000;

/** `true` quando `publishedAt` está dentro da janela de NOVO (7 dias). */
export function isNewMangaChapter(
  publishedAt: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!publishedAt) return false;
  const publishedMs = Date.parse(publishedAt);
  if (!Number.isFinite(publishedMs)) return false;
  const diffMs = nowMs - publishedMs;
  return diffMs >= 0 && diffMs < NEW_WINDOW_MS;
}

/**
 * Percentual de leitura do capítulo: `page` é a página atual 1-based
 * (semântica do PUT /me/mangas/:slug/progress), então a barra é
 * `min(page, pageCount) / pageCount`. Sem `pageCount` válido, `null`
 * (payload antigo/mock): quem renderiza omite barra e %.
 */
export function mangaProgressPercent(
  page: number,
  pageCount: number | null | undefined,
): number | null {
  if (
    !pageCount ||
    !Number.isFinite(pageCount) ||
    pageCount <= 0 ||
    !Number.isFinite(page)
  ) {
    return null;
  }
  const clamped = Math.min(Math.max(page, 0), pageCount);
  return Math.round((clamped / pageCount) * 100);
}

/** Validação estrutural de um item do feed `latest-chapters`. */
export function isLatestChapter(value: unknown): value is LatestChapter {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<LatestChapter>;
  return (
    typeof row.chapterId === "string" &&
    row.chapterId.length > 0 &&
    typeof row.number === "number" &&
    typeof row.title === "string" &&
    typeof row.language === "string" &&
    typeof row.pageCount === "number" &&
    typeof row.publishedAt === "string" &&
    !!row.manga &&
    typeof row.manga.slug === "string" &&
    typeof row.manga.title === "string"
  );
}

const MANGA_STATUSES: readonly Manga["status"][] = [
  "ONGOING",
  "COMPLETED",
  "HIATUS",
  "CANCELLED",
];

/**
 * Validação estrutural de um item do catálogo (`GET /mangas`): só o que
 * hero/cards consomem — slug/título não vazios, sinopse e listas de
 * gêneros/idiomas presentes, status conhecido e capa string|null.
 * Payload fora disso é descartado pelo fetcher do hero/rail popular.
 */
export function isCatalogManga(value: unknown): value is Manga {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Manga>;
  return (
    typeof row.slug === "string" &&
    row.slug.length > 0 &&
    typeof row.title === "string" &&
    row.title.length > 0 &&
    typeof row.synopsis === "string" &&
    Array.isArray(row.genres) &&
    row.genres.every((genre) => typeof genre === "string") &&
    Array.isArray(row.languages) &&
    row.languages.every((language) => typeof language === "string") &&
    typeof row.status === "string" &&
    (MANGA_STATUSES as readonly string[]).includes(row.status) &&
    (row.coverUrl === null ||
      row.coverUrl === undefined ||
      typeof row.coverUrl === "string") &&
    (row.author === null ||
      row.author === undefined ||
      typeof row.author === "string")
  );
}

/** Progresso mais recente da obra, por `progress.updatedAt`. */
export function latestMangaProgress(
  entry: MangaEntry,
): MangaProgress | undefined {
  return [...entry.progress].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  )[0];
}
