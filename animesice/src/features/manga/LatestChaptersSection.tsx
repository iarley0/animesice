import { serverFetchJson } from "@/lib/api-server";
import type { LatestChapter } from "./types";
import { isLatestChapter } from "./helpers";
import { MangaChapterCard } from "./MangaChapterCard";
import { SectionLabel } from "@/components/common/SectionLabel";
import { Reveal, RevealStagger } from "@/components/core/Reveal";

const HOME_FEED_OPTIONS = {
  cache: "force-cache" as const,
  next: { revalidate: 60 },
};

/**
 * Prateleira "Últimos capítulos de mangá" — servidor, no molde das seções
 * de HomeSections (LatestSection): busca o feed público
 * `GET /mangas/latest-chapters` com revalidate de 60s e renderiza a grade
 * de MangaChapterCard. Feed vazio, indisponível ou malformado não renderiza
 * nada (mesma filosofia das rails pessoais): seção quebrada nunca aparece.
 *
 * `items` permite à página buscar em paralelo com o restante dos dados
 * (ex.: /mangas dispara catálogo e feed juntos, sem waterfall) e só passar
 * o resultado; omitido, a seção busca sozinha (uso na home, sob Suspense).
 */
export async function LatestChaptersSection({
  items,
  limit = 12,
  className = "mb-8",
}: {
  items?: LatestChapter[] | null;
  limit?: number;
  className?: string;
}) {
  const resolved =
    items !== undefined
      ? items
      : await serverFetchJson<LatestChapter[]>(
          `/mangas/latest-chapters?limit=${limit}`,
          HOME_FEED_OPTIONS,
        );
  const chapters = (resolved ?? []).filter(isLatestChapter);
  if (chapters.length === 0) return null;

  return (
    <Reveal className={className}>
      <section
        aria-labelledby="shelf-manga-latest"
        className="[content-visibility:auto] [contain-intrinsic-size:auto_480px]"
      >
        <SectionLabel id="shelf-manga-latest" className="mb-4">
          Últimos capítulos de mangá{" "}
          <span className="shelf-label-data">
            {chapters.length} {chapters.length === 1 ? "capítulo" : "capítulos"}
          </span>
        </SectionLabel>
        <RevealStagger className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {chapters.map((chapter, i) => (
            <MangaChapterCard
              key={chapter.chapterId}
              chapter={chapter}
              priority={i < 2}
            />
          ))}
        </RevealStagger>
      </section>
    </Reveal>
  );
}

export default LatestChaptersSection;
