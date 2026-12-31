import {
  animeFormatLabel,
  animeSeasonLabel,
  animeStatusLabel,
} from "./anime-labels.ts";

export const DEFAULT_BUSCAR_SORT = "rating";

export const BUSCAR_YEARS = [
  2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014,
  2013, 2012, 2011, 2010, 2009, 2008, 2007, 2006, 2005, 2004, 2003, 2002, 2001,
  2000,
] as const;

export const BUSCAR_AUDIO_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "LEGENDADO", label: "Legendado" },
  { value: "DUBLADO", label: "Dublado" },
] as const;

export const BUSCAR_FORMAT_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "TV", label: "TV" },
  { value: "MOVIE", label: "Filme" },
  { value: "OVA", label: "OVA" },
  { value: "ONA", label: "ONA" },
  { value: "SPECIAL", label: "Especial" },
  { value: "MUSIC", label: "Música" },
] as const;

export const BUSCAR_STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "LANCAMENTO", label: "Em lançamento" },
  { value: "FINALIZADO", label: "Finalizado" },
  { value: "EM_BREVE", label: "Em breve" },
  { value: "PAUSADO", label: "Pausado" },
] as const;

export const BUSCAR_SEASON_OPTIONS = [
  { value: "", label: "Todas" },
  { value: "WINTER", label: "Inverno" },
  { value: "SPRING", label: "Primavera" },
  { value: "SUMMER", label: "Verão" },
  { value: "FALL", label: "Outono" },
] as const;

export const BUSCAR_SORT_OPTIONS = [
  { value: "rating", label: "Nota" },
  { value: "recentlyAdded", label: "Recentes" },
  { value: "year", label: "Ano" },
  { value: "title", label: "Título (A-Z)" },
] as const;

export interface BuscarState {
  q: string;
  genres: string[];
  status: string;
  audio: string;
  format: string;
  year: string;
  season: string;
  sort: string;
  adult: boolean;
  page: number;
}

export type BuscarFilterKey =
  | "q"
  | "genre"
  | "adult"
  | "audio"
  | "format"
  | "status"
  | "year"
  | "season"
  | "sort";

export interface BuscarChip {
  key: string;
  label: string;
  removeHref: string;
  removeAriaLabel: string;
}

export type GenreNameLookup =
  | ReadonlyMap<string, string>
  | Readonly<Record<string, string>>;

function normalizeGenres(genres: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of genres) {
    for (const part of raw.split(",")) {
      const slug = part.trim();
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      result.push(slug);
    }
  }
  return result;
}

function normalizePage(page: number): number {
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.floor(page);
}

function lookupGenreName(
  genreNameBySlug: GenreNameLookup | undefined,
  slug: string,
): string | undefined {
  if (!genreNameBySlug) return undefined;
  if (genreNameBySlug instanceof Map) {
    return genreNameBySlug.get(slug);
  }
  return (genreNameBySlug as Readonly<Record<string, string>>)[slug];
}

function audioLabel(value: string): string {
  if (value === "DUBLADO") return "Dublado";
  if (value === "LEGENDADO") return "Legendado";
  return value;
}

/**
 * Monta `/buscar?...` preservando os nomes públicos de query params
 * (`q`, nunca `search`). Reseta `page` para `1` quando filtros mudam via
 * `overrides`, a menos que `overrides.page` seja informado explicitamente.
 */
export function buildBuscarHref(
  state: BuscarState,
  overrides?: Partial<BuscarState>,
): string {
  const hasOverrides = overrides !== undefined && Object.keys(overrides).length > 0;
  const merged: BuscarState = {
    ...state,
    ...overrides,
    page:
      overrides?.page !== undefined
        ? normalizePage(overrides.page)
        : hasOverrides
          ? 1
          : normalizePage(state.page),
  };

  const q = merged.q.trim();
  const genres = normalizeGenres(merged.genres);
  const status = merged.status.trim();
  const audio = merged.audio.trim();
  const format = merged.format.trim();
  const year = merged.year.trim();
  const season = merged.season.trim();
  const sort = merged.sort.trim();
  const adult = merged.adult;

  const hasAnyParam = Boolean(
    q ||
      genres.length > 0 ||
      status ||
      audio ||
      format ||
      year ||
      season ||
      sort ||
      adult,
  );

  if (!hasAnyParam && merged.page <= 1 && overrides?.page === undefined) {
    return "/buscar";
  }

  const p = new URLSearchParams();
  p.set("page", String(merged.page));
  if (q) p.set("q", q);
  if (genres.length > 0) p.set("genres", genres.join(","));
  if (status) p.set("status", status);
  if (audio) p.set("audio", audio);
  if (format) p.set("format", format);
  if (year) p.set("year", year);
  if (season) p.set("season", season);
  if (sort) p.set("sort", sort);
  if (adult) p.set("adult", "1");
  return `/buscar?${p.toString()}`;
}

/**
 * Remove individualmente um filtro (ou um único gênero pelo slug),
 * preservando todos os demais parâmetros e resetando `page` para `1`.
 */
export function removeFilterFromState(
  state: BuscarState,
  key: BuscarFilterKey,
  value?: string,
): BuscarState {
  const next: BuscarState = {
    ...state,
    genres: normalizeGenres(state.genres),
    page: 1,
  };

  switch (key) {
    case "q":
      next.q = "";
      break;
    case "genre":
      next.genres = value ? next.genres.filter((slug) => slug !== value) : [];
      break;
    case "adult":
      next.adult = false;
      break;
    case "audio":
      next.audio = "";
      break;
    case "format":
      next.format = "";
      break;
    case "status":
      next.status = "";
      break;
    case "year":
      next.year = "";
      break;
    case "season":
      next.season = "";
      break;
    case "sort":
      next.sort = "";
      break;
  }

  return next;
}

/**
 * Conta filtros ativos do drawer (cada gênero selecionado + adult + audio +
 * format + status + year + season). Não conta `q` nem `sort`, pois ambos
 * ficam visíveis diretamente na barra superior mobile.
 */
export function countActiveFilters(state: BuscarState): number {
  let count = normalizeGenres(state.genres).length;
  if (state.adult) count += 1;
  if (state.audio.trim()) count += 1;
  if (state.format.trim()) count += 1;
  if (state.status.trim()) count += 1;
  if (state.year.trim()) count += 1;
  if (state.season.trim()) count += 1;
  return count;
}

/**
 * Constrói os chips de filtros ativos com links individuais de remoção que
 * preservam todos os demais parâmetros da busca.
 */
export function buildActiveChips(
  state: BuscarState,
  genreNameBySlug?: GenreNameLookup,
): BuscarChip[] {
  const chips: BuscarChip[] = [];
  const q = state.q.trim();

  if (q) {
    chips.push({
      key: "q",
      label: `"${q}"`,
      removeHref: buildBuscarHref(removeFilterFromState(state, "q")),
      removeAriaLabel: `Remover busca "${q}"`,
    });
  }

  for (const slug of normalizeGenres(state.genres)) {
    const label = lookupGenreName(genreNameBySlug, slug) ?? slug;
    chips.push({
      key: `genre:${slug}`,
      label,
      removeHref: buildBuscarHref(removeFilterFromState(state, "genre", slug)),
      removeAriaLabel: `Remover gênero ${label}`,
    });
  }

  if (state.adult) {
    chips.push({
      key: "adult",
      label: "+18",
      removeHref: buildBuscarHref(removeFilterFromState(state, "adult")),
      removeAriaLabel: "Remover filtro +18",
    });
  }

  const audio = state.audio.trim();
  if (audio) {
    const label = audioLabel(audio);
    chips.push({
      key: "audio",
      label,
      removeHref: buildBuscarHref(removeFilterFromState(state, "audio")),
      removeAriaLabel: `Remover filtro de áudio ${label}`,
    });
  }

  const format = state.format.trim();
  if (format) {
    const label = animeFormatLabel(format);
    chips.push({
      key: "format",
      label,
      removeHref: buildBuscarHref(removeFilterFromState(state, "format")),
      removeAriaLabel: `Remover filtro de formato ${label}`,
    });
  }

  const status = state.status.trim();
  if (status) {
    const label = animeStatusLabel(status);
    chips.push({
      key: "status",
      label,
      removeHref: buildBuscarHref(removeFilterFromState(state, "status")),
      removeAriaLabel: `Remover filtro de status ${label}`,
    });
  }

  const year = state.year.trim();
  if (year) {
    chips.push({
      key: "year",
      label: year,
      removeHref: buildBuscarHref(removeFilterFromState(state, "year")),
      removeAriaLabel: `Remover filtro de ano ${year}`,
    });
  }

  const season = state.season.trim();
  if (season) {
    const label = animeSeasonLabel(season);
    chips.push({
      key: "season",
      label,
      removeHref: buildBuscarHref(removeFilterFromState(state, "season")),
      removeAriaLabel: `Remover filtro de temporada ${label}`,
    });
  }

  return chips;
}
