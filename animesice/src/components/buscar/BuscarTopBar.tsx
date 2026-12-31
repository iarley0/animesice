"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "@/runtime/navigation";
import { SearchField } from "@/components/ui/SearchField";
import {
  BUSCAR_AUDIO_OPTIONS,
  BUSCAR_FORMAT_OPTIONS,
  BUSCAR_SEASON_OPTIONS,
  BUSCAR_SORT_OPTIONS,
  BUSCAR_STATUS_OPTIONS,
  BUSCAR_YEARS,
  DEFAULT_BUSCAR_SORT,
  buildBuscarHref,
  countActiveFilters,
  type BuscarState,
} from "@/lib/buscar-params";
import type { Genre } from "@/types";

const FOCUSABLE =
  "input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

interface BuscarTopBarProps {
  state: BuscarState;
  genres: Genre[];
}

export function BuscarTopBar({ state, genres }: BuscarTopBarProps) {
  const router = useRouter();
  const [query, setQuery] = useState(state.q);
  const [open, setOpen] = useState(false);

  const [draftGenres, setDraftGenres] = useState<string[]>(state.genres);
  const [draftAdult, setDraftAdult] = useState(state.adult);
  const [draftAudio, setDraftAudio] = useState(state.audio);
  const [draftFormat, setDraftFormat] = useState(state.format);
  const [draftStatus, setDraftStatus] = useState(state.status);
  const [draftYear, setDraftYear] = useState(state.year);
  const [draftSeason, setDraftSeason] = useState(state.season);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusRef = useRef(true);

  const activeCount = countActiveFilters(state);

  useEffect(() => {
    setQuery(state.q);
  }, [state.q]);

  const closeDrawer = useCallback((restoreFocus = true) => {
    restoreFocusRef.current = restoreFocus;
    setOpen(false);
  }, []);

  const openDrawer = () => {
    setDraftGenres(state.genres);
    setDraftAdult(state.adult);
    setDraftAudio(state.audio);
    setDraftFormat(state.format);
    setDraftStatus(state.status);
    setDraftYear(state.year);
    setDraftSeason(state.season);
    restoreFocusRef.current = true;
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const media = window.matchMedia?.("(min-width: 768px)");
    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) closeDrawer(false);
    };
    media?.addEventListener("change", handleMediaChange);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer(true);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter(
        (el) =>
          el.tabIndex >= 0 &&
          !el.hasAttribute("disabled") &&
          !el.closest("[hidden], [inert], [aria-hidden='true']") &&
          el.getClientRects().length > 0,
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    const triggerEl = triggerRef.current;

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      media?.removeEventListener("change", handleMediaChange);
      if (restoreFocusRef.current) {
        triggerEl?.focus();
      }
    };
  }, [open, closeDrawer]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(buildBuscarHref(state, { q: query.trim(), page: 1 }));
  };

  const handleSortChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextSort = event.currentTarget.value;
    router.push(buildBuscarHref(state, { q: query.trim(), sort: nextSort, page: 1 }));
  };

  const toggleDraftGenre = (slug: string) => {
    setDraftGenres((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug],
    );
  };

  const handleApplyFilters = () => {
    const href = buildBuscarHref(state, {
      q: query.trim(),
      genres: draftGenres,
      adult: draftAdult,
      audio: draftAudio,
      format: draftFormat,
      status: draftStatus,
      year: draftYear,
      season: draftSeason,
      page: 1,
    });
    closeDrawer(false);
    router.push(href);
  };

  const handleClearFilters = () => {
    const href = buildBuscarHref(state, {
      q: query.trim(),
      genres: [],
      adult: false,
      audio: "",
      format: "",
      status: "",
      year: "",
      season: "",
      page: 1,
    });
    closeDrawer(false);
    router.push(href);
  };

  const draftGenreSet = new Set(draftGenres);
  const draftIncludeAdult = draftAdult || draftGenreSet.has("hentai");
  const visibleGenres = genres.filter(
    (g) => draftIncludeAdult || g.slug !== "hentai",
  );
  const draftActiveCount = countActiveFilters({
    ...state,
    genres: draftGenres,
    adult: draftAdult,
    audio: draftAudio,
    format: draftFormat,
    status: draftStatus,
    year: draftYear,
    season: draftSeason,
  });

  return (
    <div className="mb-4 space-y-3 md:hidden">
      <form
        method="get"
        action="/buscar"
        onSubmit={handleSearchSubmit}
        className="min-w-0"
      >
        {state.genres.length > 0 && (
          <input type="hidden" name="genres" value={state.genres.join(",")} />
        )}
        {state.status && <input type="hidden" name="status" value={state.status} />}
        {state.audio && <input type="hidden" name="audio" value={state.audio} />}
        {state.format && <input type="hidden" name="format" value={state.format} />}
        {state.year && <input type="hidden" name="year" value={state.year} />}
        {state.season && <input type="hidden" name="season" value={state.season} />}
        {state.sort && <input type="hidden" name="sort" value={state.sort} />}
        {state.adult && <input type="hidden" name="adult" value="1" />}
        <SearchField
          name="q"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder="Título..."
          aria-label="Buscar por título"
          enterKeyHint="search"
          maxLength={100}
        />
      </form>

      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="buscar-mobile-sort" className="sr-only">
            Ordenar por
          </label>
          {/* Sem atributo `name="sort"` para não duplicar o select do desktop
              no DOM (Playwright strict mode em `select[name="sort"]`). */}
          <select
            id="buscar-mobile-sort"
            value={state.sort || DEFAULT_BUSCAR_SORT}
            onChange={handleSortChange}
            className="field min-h-11"
          >
            {BUSCAR_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button
          ref={triggerRef}
          type="button"
          onClick={openDrawer}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? "buscar-filters-sheet" : undefined}
          data-selected={activeCount > 0 ? "true" : undefined}
          className="btn-filter shrink-0 whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 4h12M4 8h8M6.5 12h3" strokeLinecap="round" />
          </svg>
          <span>{activeCount > 0 ? `Filtros (${activeCount})` : "Filtros"}</span>
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center md:hidden">
          <button
            type="button"
            aria-label="Fechar filtros"
            tabIndex={-1}
            onClick={() => closeDrawer(true)}
            className="absolute inset-0 h-full w-full bg-black/75"
          />

          <div
            id="buscar-filters-sheet"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Filtros de busca"
            className="relative z-10 flex max-h-[85dvh] w-full flex-col border-t border-hairline bg-panel text-snow motion-safe:animate-[buscarSheetIn_200ms_cubic-bezier(0.23,1,0.32,1)] motion-reduce:animate-none"
          >
            <div className="relative flex items-center justify-between border-b border-hairline px-4 pb-3 pt-4">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-hairline"
                />
                <h2 className="font-display text-base text-ice">
                  Filtros de busca
                </h2>
                {draftActiveCount > 0 && (
                  <span className="font-mono text-caption text-mist tabular-nums">
                    ({draftActiveCount})
                  </span>
                )}
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => closeDrawer(true)}
                aria-label="Fechar filtros"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-mist transition-colors hover:bg-ice/10 hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  aria-hidden="true"
                >
                  <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
              {visibleGenres.length > 0 && (
                <fieldset>
                  <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
                    Gêneros
                  </legend>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {visibleGenres.map((genre) => {
                      const checked = draftGenreSet.has(genre.slug);
                      return (
                        <label
                          key={genre.id}
                          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2 text-body-sm text-mist transition-colors hover:bg-white/5 hover:text-ice"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDraftGenre(genre.slug)}
                            className="h-4 w-4 accent-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
                          />
                          <span className="min-w-0 flex-1 truncate">{genre.name}</span>
                          {genre._count && (
                            <span className="font-mono text-caption text-mist-soft tabular-nums">
                              {genre._count.animes}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <fieldset>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2 text-body-sm text-mist transition-colors hover:bg-white/5 hover:text-ice">
                  <input
                    type="checkbox"
                    checked={draftAdult}
                    onChange={(event) => setDraftAdult(event.currentTarget.checked)}
                    className="h-4 w-4 accent-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
                  />
                  Conteúdo adulto (+18)
                </label>
              </fieldset>

              <fieldset>
                <label
                  htmlFor="buscar-sheet-audio"
                  className="mb-2 block font-mono text-caption uppercase tracking-wider text-mist"
                >
                  Áudio
                </label>
                <select
                  id="buscar-sheet-audio"
                  value={draftAudio}
                  onChange={(event) => setDraftAudio(event.currentTarget.value)}
                  className="field min-h-11"
                >
                  {BUSCAR_AUDIO_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </fieldset>

              <fieldset>
                <label
                  htmlFor="buscar-sheet-format"
                  className="mb-2 block font-mono text-caption uppercase tracking-wider text-mist"
                >
                  Formato
                </label>
                <select
                  id="buscar-sheet-format"
                  value={draftFormat}
                  onChange={(event) => setDraftFormat(event.currentTarget.value)}
                  className="field min-h-11"
                >
                  {BUSCAR_FORMAT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </fieldset>

              <fieldset>
                <label
                  htmlFor="buscar-sheet-status"
                  className="mb-2 block font-mono text-caption uppercase tracking-wider text-mist"
                >
                  Status
                </label>
                <select
                  id="buscar-sheet-status"
                  value={draftStatus}
                  onChange={(event) => setDraftStatus(event.currentTarget.value)}
                  className="field min-h-11"
                >
                  {BUSCAR_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </fieldset>

              <fieldset>
                <label
                  htmlFor="buscar-sheet-year"
                  className="mb-2 block font-mono text-caption uppercase tracking-wider text-mist"
                >
                  Ano
                </label>
                <select
                  id="buscar-sheet-year"
                  value={draftYear}
                  onChange={(event) => setDraftYear(event.currentTarget.value)}
                  className="field min-h-11"
                >
                  <option value="">Todos</option>
                  {BUSCAR_YEARS.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
              </fieldset>

              <fieldset>
                <label
                  htmlFor="buscar-sheet-season"
                  className="mb-2 block font-mono text-caption uppercase tracking-wider text-mist"
                >
                  Temporada
                </label>
                <select
                  id="buscar-sheet-season"
                  value={draftSeason}
                  onChange={(event) => setDraftSeason(event.currentTarget.value)}
                  className="field min-h-11"
                >
                  {BUSCAR_SEASON_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </fieldset>
            </div>

            <div className="flex items-center gap-3 border-t border-hairline bg-panel px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={handleClearFilters}
                className="btn-ghost flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={handleApplyFilters}
                className="btn-ice flex-[2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
              >
                Aplicar filtros
              </button>
            </div>
          </div>

          <style>{`@keyframes buscarSheetIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } } @media (prefers-reduced-motion: reduce) { #buscar-filters-sheet { animation: none !important; } }`}</style>
        </div>
      )}
    </div>
  );
}
