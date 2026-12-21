"use client";

import { AdaptiveImage } from "@/components/common/AdaptiveImage";

import { useEffect, useState } from "react";
import { PaginationControls } from "@/components/ui/PaginationControls";
import Link from "@/runtime/link";
import { api } from "@/lib/api";
import type { CommunityListSummary } from "@/types";
import { PageTitle } from "@/components/ui/PageTitle";
import { Avatar } from "@/components/common/Avatar";
import { displayName } from "@/lib/displayName";

const SORTS = [
  { value: "recent", label: "Recentes" },
  { value: "views", label: "Mais vistas" },
  { value: "saved", label: "Mais salvas" },
  { value: "liked", label: "Mais curtidas" },
] as const;

export function CommunityListsView() {
  const [items, setItems] = useState<CommunityListSummary[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [sort, setSort] = useState<string>("recent");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [activeTag, setActiveTag] = useState("");
  const [type, setType] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    api
      .listCommunityLists({
        page,
        limit: 20,
        sort,
        q: query || undefined,
        tag: activeTag || undefined,
        type: type || undefined,
      })
      .then((res) => {
        if (!cancelled) {
          setItems(res.data);
          setTotalPages(res.meta.totalPages || 1);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, sort, query, activeTag, type]);

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PageTitle text="Listas da comunidade" badge="curadoria" />
        <Link
          href="/comunidade/listas/nova"
          className="btn-ice w-full sm:w-auto"
        >
          Criar lista
        </Link>
      </div>
      <p className="mb-4 max-w-2xl text-body-sm text-mist">
        Listas públicas feitas pela comunidade para descobrir animes e filmes
        por tema, humor e curadoria real. Critérios de ordenação são
        transparentes: recentes, mais vistas, mais salvas ou mais curtidas.
      </p>

      <div className="mb-5 grid gap-3">
        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(q.trim());
            setActiveTag(tag.trim());
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar listas..."
            aria-label="Buscar listas"
            className="field col-span-2 min-w-0 sm:col-span-1"
          />
          <input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="Tag"
            aria-label="Tag"
            className="field min-w-0"
          />
          <button
            className="btn-ghost"
            disabled={loading}
            aria-busy={loading}
            type="submit"
          >
            {loading ? "Buscando…" : "Buscar"}
          </button>
        </form>
        <div
          role="group"
          aria-label="Tipo"
          className="grid grid-cols-3 gap-2 sm:flex"
        >
          {[
            { value: "", label: "Todos" },
            { value: "ANIME", label: "Anime" },
            { value: "MOVIE", label: "Filme" },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => {
                setType(t.value);
                setPage(1);
              }}
              aria-pressed={type === t.value}
              className="btn-filter flex-1 px-2 sm:flex-none sm:px-3"
            >
              {t.label}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label="Ordenar"
          className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
        >
          {SORTS.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => {
                setSort(s.value);
                setPage(1);
              }}
              aria-pressed={sort === s.value}
              className="btn-filter flex-1 px-2 sm:flex-none sm:px-3"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert">Não foi possível buscar listas. Tente outra vez.</p>
      ) : loading ? (
        <p role="status" className="text-body-sm text-mist">
          Carregando listas...
        </p>
      ) : items.length === 0 ? (
        <div className="border border-hairline bg-panel p-8 text-center">
          <p className="font-display text-xl text-snow">
            Nenhuma lista encontrada.
          </p>
          <p className="mt-2 text-body-sm text-mist">
            Seja o primeiro a criar uma curadoria e ajudar a comunidade a
            descobrir algo bom.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((list) => (
            <Link
              key={list.id}
              href={`/comunidade/listas/${list.slug}`}
              className="group min-w-0 rounded border border-hairline bg-panel p-4 transition-colors hover:border-ice/50 active:bg-ice/10 [overflow-wrap:anywhere]"
            >
              <div className="mb-3 grid grid-cols-4 gap-1 overflow-hidden">
                {(list.items ?? []).slice(0, 4).map((it, i) => (
                  <div key={i} className="aspect-[3/4] bg-slate/40">
                    {it.anime.coverImage ? (
                      <AdaptiveImage
                        width={144}
                        height={216}
                        src={it.anime.coverImage}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                ))}
                {Array.from({
                  length: Math.max(0, 4 - (list.items?.length ?? 0)),
                }).map((_, i) => (
                  <div key={`e${i}`} className="aspect-[3/4] bg-slate/20" />
                ))}
              </div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-snow group-hover:text-ice">
                    {list.title}
                  </h2>
                  {list.description ? (
                    <p className="mt-1 line-clamp-2 text-body-sm text-mist">
                      {list.description}
                    </p>
                  ) : null}
                </div>
                <span className="border border-hairline px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-mist">
                  {list.isPublic ? "Pública" : "Privada"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-body-sm text-mist">
                <span className="inline-flex items-center gap-2">
                  <Avatar
                    name={displayName(list.owner)}
                    src={list.owner.avatar}
                    size={20}
                  />
                  {displayName(list.owner)}
                </span>
                <span>{list._count.items} títulos</span>
                <span>{list.views} views</span>
                <span>{list._count.saves} salvos</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <PaginationControls
        busy={loading}
        label="Listas"
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
      />
    </div>
  );
}
