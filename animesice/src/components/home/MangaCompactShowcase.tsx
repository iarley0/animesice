import Link from "@/runtime/link";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import { SectionLabel } from "@/components/common/SectionLabel";
import { MangaCard } from "@/features/manga/MangaCard";
import { isLatestChapter, mangaCoverUrl } from "@/features/manga/helpers";
import type { LatestChapter, Manga } from "@/features/manga/types";
import { blur } from "@/lib/blur";
import { safeImageSrc } from "@/lib/url";

const MAX_POPULAR_MANGAS = 8;
const MAX_LATEST_CHAPTERS = 6;

/**
 * Vitrine compacta de Mangás na Home: consolida o destaque popular e os
 * capítulos recentes em um único bloco coeso, mantendo os componentes
 * completos (MangaHero, MangaTrendingRail, LatestChaptersSection) intactos
 * para uso em `/mangas`.
 */
export function MangaCompactShowcase({
  mangas,
  latestChapters,
}: {
  mangas: Manga[];
  latestChapters?: LatestChapter[] | null;
}) {
  const popular = mangas.slice(0, MAX_POPULAR_MANGAS);
  const chapters = (latestChapters ?? [])
    .filter(isLatestChapter)
    .slice(0, MAX_LATEST_CHAPTERS);

  if (popular.length === 0 && chapters.length === 0) return null;

  return (
    <section
      aria-labelledby="shelf-mangas-home"
      className="mb-12 [content-visibility:auto] [contain-intrinsic-size:auto_520px]"
    >
      <div className="border border-hairline bg-panel/40 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SectionLabel id="shelf-mangas-home" className="mb-0 flex-1">
            Mangás
          </SectionLabel>
          <Link
            href="/mangas"
            className="group inline-flex min-h-11 shrink-0 items-center border-b border-ice/50 font-sans text-body-sm text-snow transition-colors hover:border-ice hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
          >
            Explorar mangás
            <span
              className="ml-2 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            >
              →
            </span>
          </Link>
        </div>

        {popular.length > 0 && (
          <div
            role="region"
            aria-label="Mangás populares"
            tabIndex={0}
            className="scrollbar-none -mx-2 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-px-2 px-2 pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
          >
            <ul className="flex gap-3">
              {popular.map((manga) => (
                <li
                  key={manga.slug}
                  className="w-[140px] shrink-0 snap-start sm:w-[156px]"
                >
                  <MangaCard
                    manga={manga}
                    spotlight={false}
                    variant="poster"
                  />
                </li>
              ))}
            </ul>
          </div>
        )}

        {chapters.length > 0 && (
          <div
            className={
              popular.length > 0
                ? "mt-5 border-t border-hairline pt-4"
                : undefined
            }
          >
            <p className="mb-3 font-mono text-caption uppercase tracking-wider text-mist">
              Últimos capítulos
            </p>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {chapters.map((chapter) => {
                const href = `/mangas/${encodeURIComponent(chapter.manga.slug)}/ler/${encodeURIComponent(chapter.chapterId)}`;
                const resolvedCover = chapter.manga.coverUrl
                  ? safeImageSrc(mangaCoverUrl(chapter.manga.coverUrl))
                  : undefined;

                return (
                  <li key={chapter.chapterId}>
                    <Link
                      href={href}
                      title={`${chapter.manga.title} — Capítulo ${chapter.number}`}
                      className="group flex min-h-14 items-center gap-3 border border-hairline/70 bg-ink/40 p-2 transition-colors hover:border-ice/50 hover:bg-ice/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
                    >
                      <div
                        className="relative h-12 w-8 shrink-0 overflow-hidden bg-hairline"
                        aria-hidden="true"
                      >
                        {resolvedCover ? (
                          <AdaptiveImage
                            src={resolvedCover}
                            alt=""
                            fill
                            sizes="32px"
                            placeholder="blur"
                            blurDataURL={blur.portrait}
                            className="object-cover"
                            quality={75}
                          />
                        ) : (
                          <img
                            src={mangaCoverUrl(null)}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
                          {chapter.manga.title}
                        </p>
                        <p className="font-mono text-caption text-mist tabular-nums">
                          Cap. {chapter.number}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
