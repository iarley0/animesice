import { AnimeCard } from "@/components/common/AnimeCard";
import { BuscarSidebarForm } from "@/components/buscar/BuscarSidebarForm";
import { BuscarTopBar } from "@/components/buscar/BuscarTopBar";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageTitle } from "@/components/ui/PageTitle";
import {
  buildActiveChips,
  buildBuscarHref,
  type BuscarState,
} from "@/lib/buscar-params";
import { parsePage } from "@/lib/page";
import Link from "@/runtime/link";
import { firstParam, type PageProps } from "@/runtime/page";
import type { Anime, Genre } from "@/types";

type Data = {
  page: number;
  genres: Genre[] | null;
  results: Anime[];
  total: number;
  totalPages: number;
  failed: boolean;
};

function parseGenres(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const values = Array.isArray(raw) ? raw : [raw];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of values) {
    for (const part of entry.split(",")) {
      const slug = part.trim();
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      result.push(slug);
    }
  }
  return result;
}

export default function SearchPage({ searchParams, data }: PageProps<Data>) {
  const sp = searchParams;
  const qFromUrl = firstParam(sp.q);
  const searchFromUrl = firstParam(sp.search);
  const genres = parseGenres(sp.genres);
  const state: BuscarState = {
    q: (qFromUrl ?? searchFromUrl ?? "").trim(),
    genres,
    status: firstParam(sp.status) ?? "",
    audio: firstParam(sp.audio) ?? "",
    format: firstParam(sp.format) ?? "",
    year: firstParam(sp.year) ?? "",
    season: firstParam(sp.season) ?? "",
    sort: firstParam(sp.sort) ?? "",
    adult: firstParam(sp.adult) === "1",
    page: parsePage(sp.page),
  };

  const includeAdult = state.adult || state.genres.includes("hentai");
  const allGenres = data.genres ?? [];
  const visibleGenres = allGenres.filter(
    (g) => includeAdult || g.slug !== "hentai",
  );
  const genreNameBySlug = new Map(allGenres.map((g) => [g.slug, g.name]));

  const pageHref = (target: number) => buildBuscarHref(state, { page: target });

  const results = data.results;
  const total = data.total;
  const totalPages = data.totalPages;
  const failed = data.failed;

  const hasQuery = Boolean(
    state.q ||
      state.genres.length > 0 ||
      state.status ||
      state.audio ||
      state.format ||
      state.year ||
      state.season ||
      state.sort ||
      searchFromUrl ||
      state.adult,
  );

  const activeChips = buildActiveChips(state, genreNameBySlug);

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <PageTitle
        text="Buscar"
        badge={
          failed ? (
            "sem sinal"
          ) : hasQuery ? (
            <>
              {total} resultado{total !== 1 ? "s" : ""}
            </>
          ) : (
            "filtros"
          )
        }
      />

      {/* Mobile: busca + ordenação + botão Filtros (bottom sheet) */}
      <BuscarTopBar state={state} genres={allGenres} />

      {/* Chips de filtros ativos com remoção individual */}
      {activeChips.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex min-w-0 max-w-[20rem] items-center gap-1 border border-ice/40 bg-ice/10 py-0.5 pl-2 pr-0.5 font-sans text-caption text-ice"
            >
              <span className="truncate">{chip.label}</span>
              <Link
                href={chip.removeHref}
                aria-label={chip.removeAriaLabel}
                className="inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-sm text-ice/80 transition-colors hover:bg-ice/20 hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice md:min-h-6 md:min-w-6"
              >
                <span aria-hidden="true">×</span>
              </Link>
            </span>
          ))}
          <Link
            href="/buscar"
            className="inline-flex min-h-11 items-center px-1 font-sans text-caption text-mist underline hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice md:min-h-0"
          >
            limpar filtros
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-6 md:flex-row">
        {/* Desktop: filtros em barra lateral */}
        <BuscarSidebarForm state={state} visibleGenres={visibleGenres} />

        {/* Resultados */}
        <div className="min-w-0 flex-1">
          {!hasQuery ? (
            <EmptyState
              text="Use os filtros ou a barra de busca para encontrar títulos."
              icon={
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="20" cy="20" r="14" />
                  <path d="M32 32l8 8" strokeLinecap="round" />
                </svg>
              }
            />
          ) : failed ? (
            <EmptyState
              text="Não foi possível carregar os resultados. O sinal do catálogo está instável."
              action={
                <Link
                  href={pageHref(state.page)}
                  className="text-body-sm text-ice hover:opacity-70"
                >
                  Tentar novamente →
                </Link>
              }
            />
          ) : results.length === 0 ? (
            <EmptyState
              text="Nenhum resultado encontrado."
              action={
                <Link
                  href="/buscar"
                  className="text-body-sm text-ice hover:opacity-70"
                >
                  Limpar filtros →
                </Link>
              }
            />
          ) : (
            <>
              <p className="mb-4 font-sans text-body-sm text-mist">
                <span className="font-mono font-semibold text-ice tabular-nums">
                  {total}
                </span>{" "}
                resultado{total !== 1 ? "s" : ""} — página {state.page} de{" "}
                {totalPages}
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {results.map((a) => (
                  <AnimeCard key={a.id} anime={a} />
                ))}
              </div>

              <Pagination
                page={state.page}
                totalPages={totalPages}
                hrefFor={pageHref}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
