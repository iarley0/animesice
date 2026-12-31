import assert from "node:assert/strict";
import {
  buildActiveChips,
  buildBuscarHref,
  countActiveFilters,
  removeFilterFromState,
} from "../src/lib/buscar-params.ts";

const emptyState = {
  q: "",
  genres: [],
  status: "",
  audio: "",
  format: "",
  year: "",
  season: "",
  sort: "",
  adult: false,
  page: 1,
};

const combinedState = {
  q: "naruto",
  genres: ["acao", "comedia"],
  status: "LANCAMENTO",
  audio: "DUBLADO",
  format: "MOVIE",
  year: "2024",
  season: "WINTER",
  sort: "rating",
  adult: true,
  page: 3,
};

// 1. buildBuscarHref: vazio e paginação
assert.equal(buildBuscarHref(emptyState), "/buscar");
assert.equal(
  buildBuscarHref({ ...emptyState, q: "naruto" }, { page: 2 }),
  "/buscar?page=2&q=naruto",
);

// 2. buildBuscarHref: preserva todos os params públicos (q, nunca search)
const fullHref = buildBuscarHref(combinedState, { page: 2 });
assert.ok(fullHref.startsWith("/buscar?page=2&"), fullHref);
assert.ok(!fullHref.includes("search="), `não deve usar search=: ${fullHref}`);
const fullUrl = new URL(fullHref, "https://animesice.local");
assert.equal(fullUrl.searchParams.get("page"), "2");
assert.equal(fullUrl.searchParams.get("q"), "naruto");
assert.equal(fullUrl.searchParams.get("genres"), "acao,comedia");
assert.equal(fullUrl.searchParams.get("status"), "LANCAMENTO");
assert.equal(fullUrl.searchParams.get("audio"), "DUBLADO");
assert.equal(fullUrl.searchParams.get("format"), "MOVIE");
assert.equal(fullUrl.searchParams.get("year"), "2024");
assert.equal(fullUrl.searchParams.get("season"), "WINTER");
assert.equal(fullUrl.searchParams.get("sort"), "rating");
assert.equal(fullUrl.searchParams.get("adult"), "1");

// 3. buildBuscarHref: reseta page para 1 ao alterar filtro sem page explícito
const changedStatus = new URL(
  buildBuscarHref(combinedState, { status: "FINALIZADO" }),
  "https://animesice.local",
);
assert.equal(changedStatus.searchParams.get("page"), "1");
assert.equal(changedStatus.searchParams.get("status"), "FINALIZADO");
assert.equal(changedStatus.searchParams.get("q"), "naruto");
assert.equal(changedStatus.searchParams.get("genres"), "acao,comedia");

// 4. buildBuscarHref: remove genres/sort quando vazios e deduplica CSV
const noGenresNoSort = new URL(
  buildBuscarHref(
    { ...combinedState, genres: ["acao", " acao ", "comedia,acao"] },
    { sort: "" },
  ),
  "https://animesice.local",
);
assert.equal(noGenresNoSort.searchParams.get("genres"), "acao,comedia");
assert.equal(noGenresNoSort.searchParams.has("sort"), false);
assert.equal(
  new URL(
    buildBuscarHref(combinedState, { genres: [] }),
    "https://animesice.local",
  ).searchParams.has("genres"),
  false,
);

// 5. removeFilterFromState: remove 1 gênero mantendo o outro e todos os params
const withoutAcao = removeFilterFromState(combinedState, "genre", "acao");
assert.deepEqual(withoutAcao.genres, ["comedia"]);
assert.equal(withoutAcao.q, "naruto");
assert.equal(withoutAcao.year, "2024");
assert.equal(withoutAcao.status, "LANCAMENTO");
assert.equal(withoutAcao.sort, "rating");
assert.equal(withoutAcao.page, 1);
assert.deepEqual(combinedState.genres, ["acao", "comedia"]);

// Remoção individual das demais chaves
assert.equal(removeFilterFromState(combinedState, "q").q, "");
assert.equal(removeFilterFromState(combinedState, "adult").adult, false);
assert.equal(removeFilterFromState(combinedState, "audio").audio, "");
assert.equal(removeFilterFromState(combinedState, "format").format, "");
assert.equal(removeFilterFromState(combinedState, "status").status, "");
assert.equal(removeFilterFromState(combinedState, "year").year, "");
assert.equal(removeFilterFromState(combinedState, "season").season, "");
assert.equal(removeFilterFromState(combinedState, "sort").sort, "");

// 6. countActiveFilters: ignora q e sort, conta cada gênero + demais filtros
assert.equal(countActiveFilters(emptyState), 0);
assert.equal(
  countActiveFilters({ ...emptyState, q: "naruto", sort: "rating" }),
  0,
);
assert.equal(
  countActiveFilters({ ...emptyState, q: "naruto", sort: "year" }),
  0,
);
assert.equal(countActiveFilters(combinedState), 8); // 2 gêneros + adult + audio + format + status + year + season
assert.equal(
  countActiveFilters({
    ...emptyState,
    genres: ["acao", "comedia", "acao"],
    year: "2024",
  }),
  3,
);

// 7. buildActiveChips: rótulos corretos e removeHref preservando os demais params
const genreMap = new Map([
  ["acao", "Ação"],
  ["comedia", "Comédia"],
]);
const chips = buildActiveChips(combinedState, genreMap);
assert.deepEqual(
  chips.map((c) => c.label),
  ['"naruto"', "Ação", "Comédia", "+18", "Dublado", "Filme", "Em lançamento", "2024", "Inverno"],
);

const acaoChip = chips.find((c) => c.key === "genre:acao");
assert.ok(acaoChip);
assert.equal(acaoChip.removeAriaLabel, "Remover gênero Ação");
const acaoRemovedUrl = new URL(acaoChip.removeHref, "https://animesice.local");
assert.equal(acaoRemovedUrl.searchParams.get("page"), "1");
assert.equal(acaoRemovedUrl.searchParams.get("q"), "naruto");
assert.equal(acaoRemovedUrl.searchParams.get("genres"), "comedia");
assert.equal(acaoRemovedUrl.searchParams.get("year"), "2024");
assert.equal(acaoRemovedUrl.searchParams.get("status"), "LANCAMENTO");
assert.equal(acaoRemovedUrl.searchParams.get("audio"), "DUBLADO");
assert.equal(acaoRemovedUrl.searchParams.get("format"), "MOVIE");
assert.equal(acaoRemovedUrl.searchParams.get("season"), "WINTER");
assert.equal(acaoRemovedUrl.searchParams.get("sort"), "rating");
assert.equal(acaoRemovedUrl.searchParams.get("adult"), "1");

// Plain object lookup + fallback para slug desconhecido + Legendado
const fallbackChips = buildActiveChips(
  { ...emptyState, genres: ["misterio"], audio: "LEGENDADO" },
  { drama: "Drama" },
);
assert.deepEqual(
  fallbackChips.map((c) => c.label),
  ["misterio", "Legendado"],
);

// Remover o único filtro leva a /buscar
const onlyYearChips = buildActiveChips({ ...emptyState, year: "2024" });
assert.equal(onlyYearChips.length, 1);
assert.equal(onlyYearChips[0].removeHref, "/buscar");

console.log("All buscar-params checks passed successfully!");
