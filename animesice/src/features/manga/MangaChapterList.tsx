import Link from "@/runtime/link";
import type { Chapter, MangaProgress } from "./types";
import { isNewMangaChapter } from "./helpers";

export interface MangaChapterListProps {
  chapters: Chapter[];
  slug: string;
  /** Progresso já derivado pelo dono do estado (MangaLibraryActions) — sem fetch aqui. */
  progress: MangaProgress[];
}

let chapterDateFormatter: Intl.DateTimeFormat | null = null;
function getChapterDateFormatter() {
  return (chapterDateFormatter ??= new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }));
}

/** Data absoluta pt-BR ou `null` quando `publishedAt` falta/é inválido (nunca "Invalid Date"). */
function chapterDate(publishedAt: string | undefined): string | null {
  if (!publishedAt) return null;
  const time = Date.parse(publishedAt);
  if (!Number.isFinite(time)) return null;
  return getChapterDateFormatter().format(new Date(time));
}

type ChapterState =
  | { kind: "read" }
  | { kind: "reading"; page: number; pageCount: number }
  | { kind: "new" }
  | null;

/**
 * Lista de capítulos da obra — ordem da API preservada, linha inteira
 * navegável ao leitor. Estado por capítulo com prioridade única (nunca
 * sobrepõe selos): Lido > Em leitura ("Página P de N", em gelo) > Novo
 * (janela de 7 dias de `isNewMangaChapter`, só quando não iniciado).
 */
export function MangaChapterList({
  chapters,
  slug,
  progress,
}: MangaChapterListProps) {
  const progressByChapter = new Map(progress.map((p) => [p.chapterId, p]));

  return (
    <ol className="divide-y divide-hairline border-y border-hairline">
      {chapters.map((ch) => {
        const entry = progressByChapter.get(ch.id);
        const state: ChapterState = entry?.completed
          ? { kind: "read" }
          : entry
            ? { kind: "reading", page: entry.page, pageCount: ch.pageCount }
            : isNewMangaChapter(ch.publishedAt)
              ? { kind: "new" }
              : null;
        const date = chapterDate(ch.publishedAt);
        const meta = `${ch.language} · ${ch.pageCount} págs.`;

        return (
          <li key={ch.id}>
            <Link
              href={`/mangas/${encodeURIComponent(slug)}/ler/${encodeURIComponent(ch.id)}`}
              className="group flex min-h-[72px] items-center gap-3 px-3 py-3 transition-colors hover:bg-slate focus-visible:bg-slate md:min-h-16"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
                  Capítulo {ch.number} — {ch.title}
                </span>
                {/* Meta empilhada no mobile; no desktop vira colunas próprias. */}
                <span className="mt-1 block font-mono text-caption text-mist tabular-nums md:hidden">
                  {meta}
                  {date && <> · {date}</>}
                </span>
              </span>
              <span className="hidden shrink-0 font-mono text-caption text-mist tabular-nums md:block">
                {meta}
              </span>
              {date && (
                <time
                  dateTime={ch.publishedAt}
                  className="hidden shrink-0 font-mono text-caption text-mist tabular-nums md:block"
                >
                  {date}
                </time>
              )}
              {state?.kind === "read" && (
                <span className="shrink-0 border border-hairline px-2 py-1 font-mono text-caption uppercase tracking-wider text-mist">
                  Lido
                </span>
              )}
              {state?.kind === "reading" && (
                <span className="shrink-0 border border-ice/40 bg-ice-dim px-2 py-1 font-mono text-caption text-ice tabular-nums">
                  Página {state.page} de {state.pageCount}
                </span>
              )}
              {state?.kind === "new" && (
                <span className="shrink-0 bg-ice px-2 py-1 font-mono text-caption font-bold uppercase text-ink">
                  Novo
                </span>
              )}
              <span aria-hidden="true" className="shrink-0 text-mist">
                ›
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export default MangaChapterList;
