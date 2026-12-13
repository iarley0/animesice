import "server-only";
import { cache } from "react";
import { serverFetchJson } from "@/lib/api-server";
import { isCatalogManga } from "./helpers";
import type { Manga, MangaCatalog } from "./types";

const OPTIONS = { cache: "force-cache" as const, next: { revalidate: 60 } };

/**
 * Catálogo popular (`sort=popular`, página 1) compartilhado pelo MangaHero e
 * pelo rail "Mangás em alta" da home — mesmo molde de `getTrending` em
 * HomeSections: `cache()` dedupa as duas seções na mesma renderização e a
 * busca sai uma vez só, com revalidate de 60s. O backend fixa pageSize=24,
 * então a página 1 basta para o top 12. Payload nulo/malformado vira []
 * (quem consome não renderiza seção quebrada — filosofia das rails da home).
 */
export const getPopularMangas = cache(async (): Promise<Manga[]> => {
  const catalog = await serverFetchJson<MangaCatalog>(
    "/mangas?sort=popular&page=1",
    OPTIONS,
  );
  return (catalog?.items ?? []).filter(isCatalogManga);
});
