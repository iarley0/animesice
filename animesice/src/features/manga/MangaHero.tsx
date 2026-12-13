import Link from "next/link";
import { blur } from "@/lib/blur";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import { getPopularMangas } from "./popularCatalog";
import { mangaCoverUrl, mangaStatusLabel } from "./helpers";

/**
 * Destaque de mangá na home — espelho do hero de anime (HomeHero/HeroUI),
 * mas a obra NÃO tem banner: `coverUrl` é arte de pôster em retrato
 * (página 1, 2:3). Esticar esse retrato num banner 21:9 com `object-cover`
 * cortaria a arte ao meio, então a capa é tratada como pôster: fundo
 * atmosfera com a própria capa borrada e escurecida + pôster nítido 2:3 ao
 * lado do título/sinopse/gêneros. O item é o #1 de `sort=popular`; sem
 * catálogo (erro, vazio ou payload inválido), a seção não renderiza.
 *
 * Medidas (spec GPT-6.3-Astra §A; breakpoints sm=480/md=768/lg=1024):
 * padding/gap 16/20/24/32, capa 96/128/160/192, título
 * display-lg/display-xl/display-2xl. No mobile (<480) a grade separa em
 * duas linhas — capa + identificação (rótulo/título/autor/status) em cima,
 * sinopse/gêneros/CTAs em largura cheia embaixo; de sm em diante a capa
 * ocupa as duas linhas à esquerda e identificação+detalhes empilham à
 * direita. Gêneros: máx. 2 no mobile, 3 em sm, 4 em md+.
 *
 * O payload do catálogo não traz id de capítulo, então "Ler agora" vai
 * para a página da obra (`/mangas/:slug`, onde a lista de capítulos
 * decide a leitura) — nenhum link de capítulo é fabricado aqui.
 */
export async function MangaHero() {
  const [manga] = await getPopularMangas();
  if (!manga) return null;

  const detailHref = `/mangas/${encodeURIComponent(manga.slug)}`;
  const ongoing = manga.status === "ONGOING";
  const genres = manga.genres.slice(0, 4);
  const coverSrc = mangaCoverUrl(manga.coverUrl);

  return (
    <section
      aria-labelledby="manga-hero-title"
      className="mb-8 overflow-hidden border border-hairline bg-panel"
    >
      <div className="relative">
        {/* Backdrop de atmosfera: a capa retrato borrada só ambienta —
            nunca é o arte em foco nem um banner recortado. */}
        {manga.coverUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
          >
            <AdaptiveImage
              src={coverSrc}
              alt=""
              fill
              sizes="(max-width: 1280px) 100vw, 1340px"
              className="scale-110 object-cover opacity-30 blur-2xl"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-ink/95 via-ink/80 to-ink/40" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-transparent to-transparent" />
          </div>
        )}

        <div className="relative grid grid-cols-[6rem_minmax(0,1fr)] gap-4 p-4 [grid-template-areas:'cover_ident'_'details_details'] sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-5 sm:p-5 sm:[grid-template-areas:'cover_ident'_'cover_details'] md:grid-cols-[10rem_minmax(0,1fr)] md:gap-6 md:p-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8 lg:p-8">
          <Link
            href={detailHref}
            aria-label={`Ver ${manga.title}`}
            className="relative col-start-1 row-start-1 block w-24 shrink-0 self-start shadow-[0_16px_40px_-12px_rgba(2,4,8,0.9)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ice [grid-area:cover] sm:row-span-2 sm:w-32 md:w-40 lg:w-48"
          >
            <span
              className="card-scan relative block overflow-hidden border border-white/15"
              style={{ aspectRatio: "2 / 3" }}
            >
              {manga.coverUrl ? (
                <AdaptiveImage
                  src={coverSrc}
                  alt={`Capa de ${manga.title}`}
                  fill
                  sizes="(max-width: 479px) 96px, (max-width: 767px) 128px, (max-width: 1023px) 160px, 192px"
                  placeholder="blur"
                  blurDataURL={blur.portrait}
                  className="object-contain"
                  quality={80}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- SVG local: next/image recusaria otimizar
                <img
                  src={mangaCoverUrl(null)}
                  alt={`Capa indisponível para ${manga.title}`}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-contain"
                />
              )}
            </span>
          </Link>

          <div className="min-w-0 [grid-area:ident] col-start-2 row-start-1">
            <span className="mb-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-caption font-medium uppercase tracking-wider text-ice sm:mb-3">
              <span className="h-1 w-1 bg-ice" aria-hidden="true" />
              Destaque de mangá
              <span
                className={`inline-flex items-center gap-1.5 ${ongoing ? "text-signal" : "text-mist"}`}
              >
                {ongoing && (
                  <span className="edge-tag-live" aria-hidden="true" />
                )}
                {mangaStatusLabel(manga.status)}
              </span>
            </span>

            <h2
              id="manga-hero-title"
              className="text-balance font-display text-display-lg text-snow sm:text-display-xl lg:text-display-2xl"
            >
              {manga.title}
            </h2>

            {manga.author && (
              <p className="mt-2 text-body-sm text-mist">
                por {manga.author}
              </p>
            )}
          </div>

          <div className="min-w-0 [grid-area:details] col-span-2 row-start-2 sm:col-span-1 sm:col-start-2">
            {manga.synopsis.trim() && (
              <p className="line-clamp-3 max-w-xl text-body-sm text-mist">
                {manga.synopsis}
              </p>
            )}

            {genres.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                {genres.map((genre, index) => (
                  <span
                    key={genre}
                    className={`border border-white/15 bg-ink/40 px-2 py-1 font-mono text-caption uppercase tracking-wider text-mist ${
                      index === 2
                        ? "hidden sm:inline-flex"
                        : index === 3
                          ? "hidden md:inline-flex"
                          : ""
                    }`}
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href={detailHref}
                className="btn-ice min-h-11 flex-1 sm:flex-initial"
              >
                {/* Book-open inline (stroke): `lucide-react` não é dependência
                    do projeto — mesmo padrão dos SVGs inline de ShareButtons. */}
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
                Ler agora
              </Link>
              <Link
                href="/mangas"
                className="btn-ghost min-h-11 flex-1 sm:flex-initial"
              >
                Ver catálogo
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default MangaHero;
