import { Reveal } from "@/components/core/Reveal";
import { SectionLabel } from "@/components/common/SectionLabel";
import { MangaCard } from "./MangaCard";
import { getPopularMangas } from "./popularCatalog";

/**
 * Prateleira "Mangás em alta" — espelho do rail "No ar agora"/trending de
 * HomeSections: rolagem horizontal com snap (`role=region` focável) de
 * MangaCard ranqueado (1..N) a partir do mesmo `sort=popular` do MangaHero
 * (busca compartilhada via `getPopularMangas`, top 12). Catálogo vazio ou
 * indisponível não renderiza nada.
 */
export async function MangaTrendingRail() {
  const mangas = (await getPopularMangas()).slice(0, 12);
  if (mangas.length === 0) return null;

  return (
    <Reveal className="mb-8">
      <section
        aria-labelledby="shelf-manga-trending"
        className="[content-visibility:auto] [contain-intrinsic-size:auto_480px]"
      >
        <SectionLabel id="shelf-manga-trending" className="mb-4">
          Mangás em alta <span className="shelf-label-data">ranking</span>
        </SectionLabel>
        <div
          role="region"
          aria-label="Mangás em alta"
          tabIndex={0}
          className="scrollbar-none -mx-4 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice/60"
        >
          <ul className="flex gap-3">
            {mangas.map((manga, i) => (
              <li
                key={manga.slug}
                className="w-[148px] shrink-0 snap-start sm:w-[164px]"
              >
                <MangaCard
                  manga={manga}
                  rank={i + 1}
                  spotlight={false}
                  variant="poster"
                />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </Reveal>
  );
}

export default MangaTrendingRail;
