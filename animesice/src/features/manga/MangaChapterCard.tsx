import Link from "next/link";
import type { LatestChapter } from "./types";
import { isNewMangaChapter, mangaCoverUrl } from "./helpers";
import { blur } from "@/lib/blur";
import { timeAgo } from "@/lib/time";
import { SpotlightCard } from "@/components/core/SpotlightCard";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";

export interface MangaChapterCardProps {
  chapter: LatestChapter;
  priority?: boolean;
}

/**
 * Card de capítulo recente — molde do EpisodeCard, mas com a capa retrato
 * (2:3) do universo mangá: capa da obra, selo NOVO quando publicado dentro
 * da janela `MANGA_NEW_CHAPTER_DAYS` (7 dias, ver helpers), título da obra,
 * `Cap. N — título do capítulo`, idioma e tempo relativo. O link vai direto
 * ao leitor (`/mangas/<slug>/ler/<chapterId>`), como o EpisodeCard vai ao
 * episódio. Sem capa, o placeholder local entra como <img> comum (o
 * otimizador do Next recusaria o SVG), igual ao MangaCard.
 */
export function MangaChapterCard({
  chapter,
  priority = false,
}: MangaChapterCardProps) {
  const { manga } = chapter;
  const href = `/mangas/${encodeURIComponent(manga.slug)}/ler/${encodeURIComponent(chapter.chapterId)}`;
  const isNew = isNewMangaChapter(chapter.publishedAt);
  const relative = timeAgo(chapter.publishedAt);

  return (
    <SpotlightCard className="h-full">
      <Link
        href={href}
        title={`${manga.title} — Capítulo ${chapter.number}`}
        className="group flex h-full flex-col bg-panel transition-[background-color,box-shadow] duration-300 hover:bg-hairline hover:shadow-lg hover:shadow-black/20 focus-visible:outline-offset-4"
      >
        <div className="card-scan relative" style={{ aspectRatio: "2 / 3" }}>
          {manga.coverUrl ? (
            <AdaptiveImage
              src={mangaCoverUrl(manga.coverUrl)}
              alt={`Capa de ${manga.title}`}
              fill
              sizes="(max-width: 480px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 16vw"
              priority={priority}
              placeholder="blur"
              blurDataURL={blur.portrait}
              className="object-cover opacity-90 transition-opacity duration-500 ease-out group-hover:opacity-100"
              quality={80}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- SVG local: next/image recusaria otimizar
            <img
              src={mangaCoverUrl(null)}
              alt={`Capa indisponível para ${manga.title}`}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}

          {/* Nº do capítulo: selo do sinal, no canto (espelho do EP do EpisodeCard). */}
          <span className="absolute bottom-1.5 left-1.5 bg-ink/80 px-1.5 py-0.5 font-mono text-caption font-medium text-ice tabular-nums">
            CAP {chapter.number}
          </span>

          {isNew && (
            <span className="absolute right-1.5 top-1.5 bg-ice px-1.5 py-0.5 font-mono text-caption font-bold uppercase text-ink">
              Novo
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col px-2 py-2">
          <span className="line-clamp-1 block font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
            {manga.title}
          </span>
          <span className="mt-0.5 line-clamp-1 block font-sans text-label text-mist">
            Cap. {chapter.number}
            {chapter.title ? ` — ${chapter.title}` : ""}
          </span>
          <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-1.5">
            {chapter.language && (
              <span className="border border-hairline px-1.5 py-0.5 font-mono text-caption uppercase text-mist">
                {chapter.language}
              </span>
            )}
            {relative && (
              <time
                dateTime={chapter.publishedAt}
                className="font-mono text-caption text-mist tabular-nums"
              >
                {relative}
              </time>
            )}
            {chapter.pageCount > 0 && (
              <span className="font-mono text-caption text-mist tabular-nums">
                {chapter.pageCount} págs.
              </span>
            )}
          </span>
        </div>
      </Link>
    </SpotlightCard>
  );
}
