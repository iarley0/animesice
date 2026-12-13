import Link from "next/link";
import { notFound } from "next/navigation";
import { serverFetchJson } from "@/lib/api-server";
import type { Chapter, Manga } from "@/features/manga/types";
import MangaLibraryActions from "@/features/manga/MangaLibraryActions";
import { mangaCoverUrl, mangaStatusLabel } from "@/features/manga/helpers";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import { PageTitle } from "@/components/ui/PageTitle";
import { ShareButtons } from "@/components/common/ShareButtons";
import { blur } from "@/lib/blur";

export default async function MangaDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const manga = await serverFetchJson<Manga & { chapters: Chapter[] }>(
    `/mangas/${encodeURIComponent(slug)}`,
    { cache: "no-store" },
  );
  if (!manga) notFound();
  const ongoing = manga.status === "ONGOING";
  const facts: Array<[string, string]> = [
    ["Autor", manga.author || "—"],
    ["Arte", manga.artist || "—"],
    ["Capítulos", String(manga.chapters.length)],
    ["Idiomas", manga.languages.join(", ") || "—"],
  ];
  return (
    <article className="mx-auto max-w-shelf px-4 py-8">
      <Link href="/mangas" className="text-sm text-ice underline">
        ← Mangás
      </Link>
      <MangaLibraryActions
        manga={manga}
        chapters={manga.chapters}
        cover={
          <div className="relative aspect-[2/3] w-28 shrink-0 overflow-hidden border border-hairline bg-panel shadow-cinematic sm:w-36 md:w-[200px] lg:w-[240px]">
            {manga.coverUrl ? (
              <AdaptiveImage
                src={mangaCoverUrl(manga.coverUrl)}
                alt={`Capa de ${manga.title}`}
                fill
                sizes="(max-width: 479px) 112px, (max-width: 767px) 144px, (max-width: 1023px) 200px, 240px"
                priority
                placeholder="blur"
                blurDataURL={blur.portrait}
                className="object-contain"
                quality={85}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- placeholder SVG local: otimizador recusaria
              <img
                src={mangaCoverUrl(null)}
                alt={`Capa indisponível para ${manga.title}`}
                className="absolute inset-0 h-full w-full object-contain"
              />
            )}
          </div>
        }
        titleBlock={
          <div className="min-w-0 flex-1">
            <p className="mb-2 flex items-center gap-2 font-mono text-caption uppercase tracking-wider text-mist">
              <span>
                {ongoing && (
                  <span className="edge-tag-live" aria-hidden="true" />
                )}
                {mangaStatusLabel(manga.status)}
              </span>
            </p>
            <PageTitle variant="display" text={manga.title} />
            {manga.alternativeTitles.length > 0 && (
              <p className="mt-2 text-sm text-mist">
                Também conhecido como: {manga.alternativeTitles.join(" · ")}
              </p>
            )}
          </div>
        }
      >
        <dl className="mt-8 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-hairline bg-panel px-4 py-4 md:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="font-mono text-caption uppercase text-mist">
                {label}
              </dt>
              <dd className="mt-1 text-body-sm font-medium text-snow tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {manga.synopsis && (
          <section className="mt-8" aria-labelledby="manga-synopsis-heading">
            <h2
              id="manga-synopsis-heading"
              className="font-mono text-caption uppercase tracking-wider text-mist"
            >
              Sinopse
            </h2>
            <p className="mt-2 max-w-[75ch] whitespace-pre-line text-body leading-7 text-mist">
              {manga.synopsis}
            </p>
          </section>
        )}
        {manga.genres.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Gêneros">
            {manga.genres.map((genre) => (
              <li key={genre}>
                <Link
                  href={`/mangas?genre=${encodeURIComponent(genre)}`}
                  className="inline-flex min-h-11 items-center border border-hairline px-3 font-sans text-caption text-mist transition-colors hover:border-ice hover:text-ice"
                >
                  {genre}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {(manga.credits || manga.license || manga.sourceUrl) && (
          <div className="mt-6 space-y-2 text-body-sm">
            {manga.credits && (
              <p>
                <span className="font-mono text-caption uppercase text-mist">
                  Créditos{" "}
                </span>
                <span className="text-snow">{manga.credits}</span>
              </p>
            )}
            {manga.license && (
              <p>
                <span className="font-mono text-caption uppercase text-mist">
                  Licença{" "}
                </span>
                <span className="text-snow">{manga.license}</span>
              </p>
            )}
            {manga.sourceUrl && (
              <a
                href={manga.sourceUrl}
                rel="noopener noreferrer"
                target="_blank"
                className="inline-block text-sm text-ice underline"
              >
                Fonte ↗
              </a>
            )}
          </div>
        )}
        <div className="mt-6">
          <ShareButtons
            title={manga.title}
            url={`/mangas/${manga.slug}`}
            className="flex-wrap"
          />
        </div>
      </MangaLibraryActions>
    </article>
  );
}
