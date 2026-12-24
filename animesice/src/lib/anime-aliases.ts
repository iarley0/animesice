import type {
  Anime,
  AnimeAlias,
  EditableAnimeAliasLocale,
} from "@/types";

export interface DisplayAnimeAlias {
  locale: EditableAnimeAliasLocale;
  label: "PT-BR" | "EN";
  title: string;
  isPrimary: boolean;
}

const LOCALE_PRIORITY: Record<EditableAnimeAliasLocale, number> = {
  "pt-BR": 0,
  en: 1,
};

function normalizeCompare(value: string): string {
  return value.trim().toLocaleLowerCase("pt-BR");
}

/**
 * Ordena e deduplica os aliases localizados (pt-BR primeiro, depois en),
 * removendo entradas idênticas ao título principal.
 */
export function formatAnimeAliases(
  anime: Pick<Anime, "title" | "aliases">,
): DisplayAnimeAlias[] {
  const mainKey = normalizeCompare(anime.title ?? "");
  const seen = new Set<string>();
  const list: DisplayAnimeAlias[] = [];

  for (const entry of anime.aliases ?? []) {
    if (entry.locale !== "pt-BR" && entry.locale !== "en") continue;
    const title = entry.title?.trim();
    if (!title) continue;
    const key = normalizeCompare(title);
    if (!key || key === mainKey) continue;
    const dedupeKey = `${entry.locale}:${key}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    list.push({
      locale: entry.locale,
      label: entry.locale === "pt-BR" ? "PT-BR" : "EN",
      title,
      isPrimary: Boolean(entry.isPrimary),
    });
  }

  return list.sort((a, b) => {
    const localeDiff = LOCALE_PRIORITY[a.locale] - LOCALE_PRIORITY[b.locale];
    if (localeDiff !== 0) return localeDiff;
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.title.localeCompare(b.title, "pt-BR");
  });
}

/**
 * Escolhe um subtítulo compacto para cards: prioriza o título manual em pt-BR
 * quando difere do título principal.
 */
export function preferredCardAlias(
  anime: Pick<Anime, "title" | "aliases">,
): DisplayAnimeAlias | null {
  const aliases = formatAnimeAliases(anime);
  return aliases.find((alias) => alias.locale === "pt-BR") ?? null;
}

/**
 * Monta lista de nomes alternativos para JSON-LD (TVSeries.alternateName).
 */
export function buildAlternateNames(
  anime: Pick<Anime, "title" | "japaneseTitle" | "aliases">,
): string[] {
  const mainKey = normalizeCompare(anime.title ?? "");
  const seen = new Set<string>();
  const names: string[] = [];

  const push = (raw?: string | null) => {
    const value = raw?.trim();
    if (!value) return;
    const key = normalizeCompare(value);
    if (!key || key === mainKey || seen.has(key)) return;
    seen.add(key);
    names.push(value);
  };

  for (const alias of formatAnimeAliases(anime)) {
    push(alias.title);
  }
  push(anime.japaneseTitle);

  return names;
}

export function formatAliasesForTextarea(
  aliases: AnimeAlias[] | undefined,
  locale: EditableAnimeAliasLocale,
): string {
  return (aliases ?? [])
    .filter((entry) => entry.locale === locale && entry.title.trim().length > 0)
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)))
    .map((entry) => entry.title.trim())
    .join("\n");
}

export function parseAliasLines(
  ptBrInput: string,
  enInput: string,
): Array<{
  locale: EditableAnimeAliasLocale;
  title: string;
  isPrimary: boolean;
}> {
  const result: Array<{
    locale: EditableAnimeAliasLocale;
    title: string;
    isPrimary: boolean;
  }> = [];

  const collect = (raw: string, locale: EditableAnimeAliasLocale) => {
    const seen = new Set<string>();
    let first = true;
    for (const line of raw.split(/\r?\n/)) {
      const title = line.trim();
      if (!title) continue;
      const key = normalizeCompare(title);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ locale, title, isPrimary: first });
      first = false;
    }
  };

  collect(ptBrInput, "pt-BR");
  collect(enInput, "en");
  return result;
}
