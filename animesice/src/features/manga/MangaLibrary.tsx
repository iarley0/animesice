"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { MangaEntry } from "./types";

const KEY = "animesice:manga:guest";
function isEntry(value: unknown): value is MangaEntry {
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
function guestEntries(): MangaEntry[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value.filter(isEntry) : [];
  } catch {
    return [];
  }
}
export default function MangaLibrary() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [entries, setEntries] = useState<MangaEntry[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setEntries([]);
    setError("");
    if (loading) return;
    if (userId)
      request<MangaEntry[]>("/me/mangas")
        .then((data) => active && setEntries(data.filter(isEntry)))
        .catch(
          () => active && setError("Não foi possível carregar sua biblioteca."),
        );
    else
      try {
        setEntries(guestEntries());
      } catch {
        setEntries([]);
      }
    return () => {
      active = false;
    };
  }, [userId, loading]);
  return (
    <section className="mx-auto max-w-shelf px-4 py-8">
      <h1 className="shelf-label">Biblioteca de mangás</h1>
      <p className="mb-6 text-sm text-mist">
        {user
          ? "Sincronizada com sua conta."
          : "Biblioteca salva somente neste navegador e separada da sua conta."}
      </p>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      {entries.length === 0 && !error ? (
        <p className="text-mist">
          Sua biblioteca ainda está vazia.{" "}
          <Link href="/mangas" className="text-ice underline">
            Explorar mangás
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-white/10">
          {entries.map((e) => (
            <li
              key={e.manga.slug}
              className="flex items-center justify-between gap-4 py-4"
            >
              <Link
                href={`/mangas/${encodeURIComponent(e.manga.slug)}`}
                className="font-semibold text-ice"
              >
                {e.manga.title}
              </Link>
              <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-mist">
                <span>
                  {e.favorite ? "Favorito · " : ""}
                  {e.following ? "Acompanhando · " : ""}
                  {e.progress.filter((p) => !p.completed).length} em andamento
                </span>
                {(() => {
                  const last = [...e.progress].sort(
                    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
                  )[0];
                  return last ? (
                    <Link
                      className="text-ice underline"
                      href={`/mangas/${encodeURIComponent(e.manga.slug)}/ler/${encodeURIComponent(last.chapterId)}`}
                    >
                      {last.completed
                        ? "Reler último capítulo"
                        : "Continuar lendo"}
                    </Link>
                  ) : null;
                })()}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
