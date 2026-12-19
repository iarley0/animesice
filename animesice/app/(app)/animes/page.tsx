import Link from "@/runtime/link";
import { AnimeCard } from "@/components/common/AnimeCard";
import { Pagination } from "@/components/ui/Pagination";
import type { Anime } from "@/types";
import { SITE_URL } from "@/lib/site";
import { escapeJsonLd } from "@/lib/url";
import type { PageProps } from "@/runtime/page";

type Data = {
  page: number;
  animes: Anime[];
  total: number;
  totalPages: number;
  failed: boolean;
};

export default function AnimesPage({ data }: PageProps<Data>) {
  const { page, animes, total, totalPages, failed } = data;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Animes",
    description: "Catálogo completo de animes no AnimesIce.",
    url: `${SITE_URL}/animes`,
    isPartOf: { "@type": "WebSite", name: "AnimesIce", url: SITE_URL },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: total,
      itemListElement: animes.map((anime, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "TVSeries",
          name: anime.title,
          url: `${SITE_URL}/animes/${anime.slug}`,
        },
      })),
    },
  };

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(jsonLd) }}
      />

      <nav className="mb-4 text-caption text-mist" aria-label="Breadcrumb">
        <ol className="flex items-center gap-1">
          <li>
            <Link href="/inicio" className="hover:text-ice">
              Início
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ice">
            Animes
          </li>
        </ol>
      </nav>

      <h1 className="shelf-label">
        Animes{" "}
        {!failed && <span className="shelf-label-data">{total} títulos</span>}
      </h1>

      {animes.length === 0 ? (
        failed ? (
          <p className="text-body-sm text-mist">
            Não foi possível carregar o catálogo.{" "}
            <Link href="/animes" className="text-ice underline">Tentar novamente</Link>
          </p>
        ) : (
          <p className="text-body-sm text-mist">Nenhum anime encontrado.</p>
        )
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {animes.map((anime, i) => (
              <AnimeCard key={anime.id} anime={anime} priority={i < 6} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            hrefFor={(p) => `/animes?page=${p}`}
          />
        </>
      )}
    </div>
  );
}