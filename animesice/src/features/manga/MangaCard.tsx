import Link from "next/link";
import type { Manga } from "./types";
import { mangaCoverUrl, mangaStatusLabel } from "./helpers";
import { blur } from "@/lib/blur";
import { SpotlightCard } from "@/components/core/SpotlightCard";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";

export interface MangaCardProps {
  manga: Pick<Manga, "slug" | "title" | "coverUrl" | "status" | "author" | "languages">;
  /**
   * Posição em listas ordenadas. Imagens above-the-fold (0..3) recebem
   * `priority` para acelerar o LCP; o resto usa lazy nativo.
   */
  priority?: boolean;
  /**
   * Spotlight (brilho que segue o cursor). Por padrão ligado; grades densas
   * desligam para não empilhar efeitos no mesmo frame.
   */
  spotlight?: boolean;
  /** Versão silenciosa para prateleiras editoriais: arte e título primeiro. */
  variant?: "standard" | "poster";
  /** Posição real em listas ordenadas. */
  rank?: number;
}

/**
 * Card de poster 2:3 de mangá — espelho do AnimeCard: edge-tag inferior com
 * status (+ idioma), título e autor fora da arte, hover de varredura.
 * Capa segue a convenção já usada no catálogo/detalhe (`mangaCoverUrl`);
 * sem capa, o placeholder local entra como <img> comum (o otimizador do
 * Next recusaria o SVG) com o mesmo texto alternativo de antes.
 */
export function MangaCard({
  manga,
  priority = false,
  spotlight = true,
  variant = "standard",
  rank,
}: MangaCardProps) {
  const ongoing = manga.status === "ONGOING";
  const language = manga.languages?.[0];
  const author = manga.author || "Autor desconhecido";

  const card = (
    <Link
      href={`/mangas/${encodeURIComponent(manga.slug)}`}
      prefetch
      title={manga.title}
      className="group relative block min-w-0 bg-panel transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_16px_32px_-14px_rgba(2,4,8,0.9)] focus-visible:outline-offset-4 active:translate-y-0 active:scale-[0.98] active:duration-100"
    >
      {rank !== undefined && (
        <span
          className="absolute left-0 top-0 z-10 min-w-9 bg-snow px-2 py-1 font-display text-xl font-bold leading-none text-ink"
          aria-label={`Posição ${rank}`}
        >
          {String(rank).padStart(2, "0")}
        </span>
      )}
      <div className="card-scan relative" style={{ aspectRatio: "2 / 3" }}>
        {manga.coverUrl ? (
          <AdaptiveImage
            src={mangaCoverUrl(manga.coverUrl)}
            alt={`Capa de ${manga.title}`}
            fill
            sizes="(max-width: 479px) 45vw, (max-width: 767px) 30vw, (max-width: 1023px) 23vw, (max-width: 1279px) 19vw, 16vw"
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
      </div>

      {variant === "standard" && (
        <div className="edge-tag">
          <span className="min-w-0">
            {ongoing && <span className="edge-tag-live" aria-hidden="true" />}
            {mangaStatusLabel(manga.status)}
          </span>
          {language && <span>{language}</span>}
        </div>
      )}

      {/* Título abaixo da edge-tag, fora da arte. */}
      <span className="block px-2.5 pb-2.5 pt-2">
        <span className="line-clamp-2 block font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
          {manga.title}
        </span>
        {variant === "standard" ? (
          <span className="mt-1 block truncate font-sans text-label text-mist">
            {author}
          </span>
        ) : (
          <span className="mt-1 flex items-center gap-2 font-sans text-label text-mist">
            <span className={ongoing ? "text-signal" : undefined}>
              {mangaStatusLabel(manga.status)}
            </span>
            <span aria-hidden="true" className="text-hairline">
              /
            </span>
            <span className="min-w-0 truncate">{author}</span>
          </span>
        )}
      </span>
    </Link>
  );

  if (!spotlight) return card;
  return <SpotlightCard className="h-full">{card}</SpotlightCard>;
}
