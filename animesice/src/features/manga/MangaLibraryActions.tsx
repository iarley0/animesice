"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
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
}: {
  manga: Manga;
  chapters?: Chapter[];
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
  const latest = [...progress].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  )[0];
  const chapter = latest && chapters.find((c) => c.id === latest.chapterId);
  const completed = chapters.filter((c) =>
    progress.some((p) => p.chapterId === c.id && p.completed),
  );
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
  return (
    <div className="my-5 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          disabled={busy}
          onClick={() => toggle("favorite")}
          className="min-h-11 rounded-lg border border-white/20 px-4 text-sm hover:border-ice disabled:opacity-50"
          aria-pressed={!!entry?.favorite}
        >
          {entry?.favorite ? "★ Favorito" : "☆ Favoritar"}
        </button>
        <button
          disabled={busy}
          onClick={() => toggle("following")}
          className="min-h-11 rounded-lg border border-white/20 px-4 text-sm hover:border-ice disabled:opacity-50"
          aria-pressed={!!entry?.following}
        >
          {entry?.following ? "✓ Acompanhando" : "＋ Acompanhar"}
        </button>
      </div>
      {chapter && latest && (
        <Link
          className="block rounded-lg bg-ice/10 p-3 text-sm text-ice underline"
          href={`/mangas/${encodeURIComponent(manga.slug)}/ler/${encodeURIComponent(chapter.id)}`}
        >
          Continuar capítulo {chapter.number}, página {latest.page}
        </Link>
      )}
      {completed.length > 0 && (
        <p className="text-xs text-mist">
          Capítulos lidos:{" "}
          {completed
            .map((c) => c.number)
            .sort((a, b) => a - b)
            .join(", ")}
        </p>
      )}
      {chapters.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-mist">
            Marcar capítulo como lido
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {chapters.map((c) => (
              <button
                key={c.id}
                disabled={busy || completed.some((x) => x.id === c.id)}
                onClick={() => markRead(c)}
                className="rounded border border-white/15 px-3 py-2 text-xs disabled:opacity-40"
                aria-label={`Marcar capítulo ${c.number} como lido`}
              >
                {completed.some((x) => x.id === c.id)
                  ? `✓ ${c.number}`
                  : c.number}
              </button>
            ))}
          </div>
        </details>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
