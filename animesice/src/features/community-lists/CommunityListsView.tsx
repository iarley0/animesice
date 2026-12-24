"use client";

import { AdaptiveImage } from "@/components/common/AdaptiveImage";

import { useEffect, useState } from "react";
import { useSearchParams } from "@/runtime/navigation";
import { PaginationControls } from "@/components/ui/PaginationControls";
import Link from "@/runtime/link";
import { api } from "@/lib/api";
import type { CommunityListSummary } from "@/types";
import { PageTitle } from "@/components/ui/PageTitle";
import { Avatar } from "@/components/common/Avatar";
import { UserProfilePreview } from "@/features/social/components/UserProfilePreview";
import { displayName } from "@/lib/displayName";

const SORTS = [
  { value: "recent", label: "Recentes" },
  { value: "views", label: "Mais vistas" },
  { value: "saved", label: "Mais salvas" },
  { value: "liked", label: "Mais curtidas" },
] as const;

export function CommunityListsView() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") ?? "";
  const initialTag = searchParams.get("tag") ?? "";
  const initialSort = searchParams.get("sort") ?? "recent";
  const initialType = searchParams.get("type") ?? "";
  const initialPage = Math.max(1, Number(searchParams.get("page")) || 1);

  const [items, setItems] = useState<CommunityListSummary[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(1);
  const [sort, setSort] = useState<string>(
    SORTS.some((s) => s.value === initialSort) ? initialSort : "recent",
  );
  const [q, setQ] = useState(initialQ);
  const [query, setQuery] = useState(initialQ);
  const [tag, setTag] = useState(initialTag);
  const [activeTag, setActiveTag] = useState(initialTag);
  const [type, setType] = useState(
    initialType === "ANIME" || initialType === "MOVIE" ? initialType : "",
  );

  const hasFilters = Boolean(query || activeTag || type);

  useEffect(() => {
    const url = new URL(window.location.href);
    const setParam = (key: string, value: string, fallback = "") => {
      if (value && value !== fallback) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    };
    setParam("q", query);
    setParam("tag", activeTag);
    setParam("type", type);
    setParam("sort", sort, "recent");
    setParam("page", String(page), "1");
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) {
      window.history.replaceState(null, "", next);
    }
  }, [page, sort, query, activeTag, type]);

  function clearFilters() {
    setQ("");
    setQuery("");
    setTag("");
    setActiveTag("");
    setType("");
    setPage(1);
  }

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
            {hasFilters
              ? "Tente ajustar a busca, a tag ou o tipo para encontrar outras curadorias."
              : "Seja o primeiro a criar uma curadoria e ajudar a comunidade a descobrir algo bom."}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="btn-ghost mt-4 cursor-pointer"
            >
              Limpar filtros
            </button>
          ) : (
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/comunidade/listas/nova" className="btn-ice">
                Criar primeira Lista
              </Link>
              <Link href="/animes" className="btn-ghost">
                Explorar catálogo
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((list) => (
            <article
              key={list.id}
              className="group min-w-0 rounded border border-hairline bg-panel p-4 transition-colors hover:border-ice/50 [overflow-wrap:anywhere]"
            >
              <Link
                href={`/comunidade/listas/${list.slug}`}
                className="block active:bg-ice/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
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
                    <div
                      key={`e${i}`}
                      className="aspect-[3/4] border border-hairline/40 bg-gradient-to-br from-slate/30 via-panel to-ink/80"
                    />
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
              </Link>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-body-sm text-mist">
                <UserProfilePreview
                  user={list.owner}
                  className="inline-flex min-h-11 items-center gap-2 hover:text-ice"
                >
                  <Avatar
                    name={displayName(list.owner)}
                    src={list.owner.avatar}
                    size={20}
                  />
                  {displayName(list.owner)}
                </UserProfilePreview>
                <span>{list._count.items} títulos</span>
                <span>{list._count.likes} curtidas</span>
                <span>{list._count.saves} salvos</span>
                <span>{list.views} views</span>
              </div>
            </article>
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
