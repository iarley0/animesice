"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "@/runtime/link";
import { request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SectionLabel } from "@/components/common/SectionLabel";
import { EmptyState } from "@/components/ui/EmptyState";
import { MangaChapterList } from "./MangaChapterList";
import type { Manga, MangaEntry, Chapter } from "./types";

const KEY = "animesice:manga:guest";
function readGuest(): MangaEntry[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(value)
      ? value.filter(
          (row): row is MangaEntry =>
            !!row?.manga &&
            typeof row.manga.slug === "string" &&
            typeof row.manga.title === "string" &&
            Array.isArray(row.progress) &&
            typeof row.favorite === "boolean" &&
            typeof row.following === "boolean",
        )
      : [];
  } catch {
    return [];
  }
}
function writeGuest(entries: MangaEntry[]) {
  localStorage.setItem(KEY, JSON.stringify(entries));
}

export default function MangaLibraryActions({
  manga,
  chapters = [],
  cover,
  titleBlock,
  children,
}: {
  manga: Manga;
  chapters?: Chapter[];
  /** Slot SSR da capa (header da página); renderizado na 1ª coluna do header. */
  cover?: ReactNode;
  /** Slot SSR de status+título+titulos alternativos; 2ª coluna do header. */
  titleBlock?: ReactNode;
  /** Conteúdo editorial SSR (placar, sinopse, gêneros…) entre as ações e a lista. */
  children?: ReactNode;
}) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const currentUserId = useRef(userId);
  currentUserId.current = userId;
  const [entry, setEntry] = useState<MangaEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setEntry(null);
    setError("");
    if (loading) return;
    if (userId)
      request<MangaEntry[]>("/me/mangas")
        .then((rows) => {
          if (active)
            setEntry(rows.find((x) => x.manga.slug === manga.slug) || null);
        })
        .catch(
          () =>
            active && setError("Não foi possível sincronizar sua biblioteca."),
        );
    else setEntry(readGuest().find((x) => x.manga.slug === manga.slug) || null);
    return () => {
      active = false;
    };
  }, [userId, loading, manga.slug]);
  async function toggle(field: "favorite" | "following") {
    const actionUserId = userId;
    if (currentUserId.current !== actionUserId) return;
    setBusy(true);
    setError("");
    const next = {
      ...(entry || { manga, favorite: false, following: false, progress: [] }),
      [field]: !entry?.[field],
    };
    try {
      if (actionUserId)
        await request(`/me/mangas/${encodeURIComponent(manga.slug)}`, {
          method: "PATCH",
          body: JSON.stringify({ [field]: next[field] }),
        });
      else {
        if (currentUserId.current !== actionUserId) return;
        const rows = readGuest().filter((x) => x.manga.slug !== manga.slug);
        rows.unshift(next);
        writeGuest(rows);
      }
      if (currentUserId.current !== actionUserId) return;
      setEntry(next);
    } catch {
      if (currentUserId.current === actionUserId)
        setError("Não foi possível atualizar sua biblioteca.");
    } finally {
      setBusy(false);
    }
  }
  const progress = entry?.progress || [];
  // Só progresso que referencia capítulos reais desta obra vale para o CTA:
  // referência inválida/ausente é ignorada e cai no "Começar leitura".
  const validProgress = progress.filter((p) =>
    chapters.some((c) => c.id === p.chapterId),
  );
  const latest = [...validProgress].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  )[0];
  const latestChapter =
    latest && chapters.find((c) => c.id === latest.chapterId);
  const completed = chapters.filter((c) =>
    progress.some((p) => p.chapterId === c.id && p.completed),
  );
  // CTA primário: menor número de capítulo (empate = ordem recebida, id real
  // do payload — nunca inferido); progresso aberto continua; último
  // progresso concluído relê. Sem capítulos, sem CTA.
  const firstChapter = chapters.reduce<Chapter | undefined>(
    (acc, c) => (!acc || c.number < acc.number ? c : acc),
    undefined,
  );
  const primary =
    chapters.length > 0 && firstChapter
      ? latest && latestChapter
        ? {
            label: latest.completed
              ? "Reler último capítulo"
              : `Continuar capítulo ${latestChapter.number}, página ${latest.page}`,
            href: `/mangas/${encodeURIComponent(manga.slug)}/ler/${encodeURIComponent(latestChapter.id)}`,
          }
        : {
            label: "Começar leitura",
            href: `/mangas/${encodeURIComponent(manga.slug)}/ler/${encodeURIComponent(firstChapter.id)}`,
          }
      : null;
  const markRead = async (c: Chapter) => {
    const actionUserId = userId;
    if (currentUserId.current !== actionUserId) return;
    setBusy(true);
    setError("");
    const p = {
      chapterId: c.id,
      page: c.pageCount,
      completed: true,
      updatedAt: new Date().toISOString(),
    };
    const next = {
      ...(entry || { manga, favorite: false, following: false, progress: [] }),
      progress: [...progress.filter((x) => x.chapterId !== c.id), p],
    };
    try {
      if (actionUserId)
        await request(`/me/mangas/${encodeURIComponent(manga.slug)}/progress`, {
          method: "PUT",
          body: JSON.stringify({ chapterId: c.id, page: c.pageCount }),
        });
      else {
        if (currentUserId.current !== actionUserId) return;
        const rows = readGuest().filter((x) => x.manga.slug !== manga.slug);
        rows.unshift(next);
        writeGuest(rows);
      }
      if (currentUserId.current !== actionUserId) return;
      setEntry(next);
    } catch {
      if (currentUserId.current === actionUserId)
        setError("Não foi possível salvar o capítulo como lido.");
    } finally {
      setBusy(false);
    }
  };
  const secondaryClass = (active: boolean) =>
    `btn-ghost min-h-11 ${active ? "border-ice bg-ice-dim text-ice" : ""}`;
  return (
    <>
      <header className="mt-6 flex flex-col gap-5 md:grid md:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
        <div className="flex gap-4 sm:gap-5 md:contents">
          {cover}
          {titleBlock}
        </div>
        <div className="md:col-start-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {primary && (
              <Link
                href={primary.href}
                className="btn-primary min-h-11 w-full justify-center md:w-auto"
              >
                {primary.label}
              </Link>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => toggle("favorite")}
              className={secondaryClass(!!entry?.favorite)}
              aria-pressed={!!entry?.favorite}
            >
              {entry?.favorite ? "★ Favorito" : "☆ Favoritar"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => toggle("following")}
              className={secondaryClass(!!entry?.following)}
              aria-pressed={!!entry?.following}
            >
              {entry?.following ? "✓ Acompanhando" : "＋ Acompanhar"}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          )}
        </div>
      </header>
      {children}
      <section className="mt-10" aria-labelledby="manga-chapters-heading">
        <SectionLabel id="manga-chapters-heading" className="mb-4">
          Capítulos{" "}
          {chapters.length > 0 && (
            <span className="shelf-label-data">{chapters.length}</span>
          )}
        </SectionLabel>
        {chapters.length === 0 ? (
          <EmptyState
            variant="compact"
            text="Ainda não há capítulos disponíveis."
          />
        ) : (
          <>
            <MangaChapterList
              chapters={chapters}
              slug={manga.slug}
              progress={progress}
            />
            {completed.length > 0 && (
              <p className="mt-4 text-xs text-mist">
                Capítulos lidos:{" "}
                {completed
                  .map((c) => c.number)
                  .sort((a, b) => a - b)
                  .join(", ")}
              </p>
            )}
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-mist">
                Marcar capítulo como lido
              </summary>
              <div className="mt-2 flex flex-wrap gap-2">
                {chapters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy || completed.some((x) => x.id === c.id)}
                    onClick={() => markRead(c)}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-hairline px-3 text-xs disabled:opacity-40"
                    aria-label={`Marcar capítulo ${c.number} como lido`}
                  >
                    {completed.some((x) => x.id === c.id)
                      ? `✓ ${c.number}`
                      : c.number}
                  </button>
                ))}
              </div>
            </details>
          </>
        )}
      </section>
    </>
  );
}
