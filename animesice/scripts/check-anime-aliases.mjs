import assert from "node:assert/strict";
import {
  buildAlternateNames,
  formatAliasesForTextarea,
  formatAnimeAliases,
  parseAliasLines,
  preferredCardAlias,
} from "../src/lib/anime-aliases.ts";

const anime = {
  title: "Shingeki no Kyojin",
  japaneseTitle: "進撃の巨人",
  aliases: [
    { locale: "en", title: "Attack on Titan", isPrimary: true },
    { locale: "pt-BR", title: "Ataque dos Titãs", isPrimary: true },
    { locale: "en", title: "Shingeki no Kyojin", isPrimary: false },
    { locale: "pt-BR", title: "  ataque dos titãs  ", isPrimary: false },
  ],
};

// pt-BR vem primeiro, depois en; duplicatas e título igual ao principal são filtrados.
const display = formatAnimeAliases(anime);
assert.deepEqual(display, [
  { locale: "pt-BR", label: "PT-BR", title: "Ataque dos Titãs", isPrimary: true },
  { locale: "en", label: "EN", title: "Attack on Titan", isPrimary: true },
]);

// Card prioriza subtítulo pt-BR manual.
assert.deepEqual(preferredCardAlias(anime), {
  locale: "pt-BR",
  label: "PT-BR",
  title: "Ataque dos Titãs",
  isPrimary: true,
});

// Sem pt-BR, card não polui com subtítulo em inglês.
assert.equal(
  preferredCardAlias({
    title: "Sousou no Frieren",
    aliases: [{ locale: "en", title: "Frieren: Beyond Journey's End", isPrimary: true }],
  }),
  null,
);

// JSON-LD inclui aliases deduplicados + japaneseTitle.
assert.deepEqual(buildAlternateNames(anime), [
  "Ataque dos Titãs",
  "Attack on Titan",
  "進撃の巨人",
]);

// Helpers do formulário admin (serializar e parsear linhas).
assert.equal(formatAliasesForTextarea(anime.aliases, "pt-BR"), "Ataque dos Titãs\nataque dos titãs");
assert.deepEqual(
  parseAliasLines("Ataque dos Titãs\n\nAtaque dos Titãs\nOs Titãs", "Attack on Titan\nAOT"),
  [
    { locale: "pt-BR", title: "Ataque dos Titãs", isPrimary: true },
    { locale: "pt-BR", title: "Os Titãs", isPrimary: false },
    { locale: "en", title: "Attack on Titan", isPrimary: true },
    { locale: "en", title: "AOT", isPrimary: false },
  ],
);

console.log("check-anime-aliases: all assertions passed");
