import Link from "@/runtime/link";
import { AnimeCard } from "@/components/common/AnimeCard";
import { Pagination } from "@/components/ui/Pagination";
import type { Anime } from "@/types";
import type { PageProps } from "@/runtime/page";

type Data = {
  page: number;
  animes: Anime[];
  total: number;
  totalPages: number;
  failed: boolean;
};

export default function LancamentosPage({ data }: PageProps<Data>) {
  const { page, animes, total, totalPages, failed } = data;

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <nav className="mb-4 text-caption text-mist" aria-label="Breadcrumb">
        <ol className="flex items-center gap-1">
          <li><Link href="/inicio" className="hover:text-ice">Início</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ice">Lançamentos</li>
        </ol>
      </nav>

      <h1 className="shelf-label">
        Em lançamento{" "}
        {!failed && <span className="shelf-label-data">{total} títulos</span>}
      </h1>
      {animes.length === 0 ? (
        failed ? (
          <p className="text-body-sm text-mist">
            Não foi possível carregar os lançamentos.{" "}
            <Link href="/lancamentos" className="text-ice underline">Tentar novamente</Link>
          </p>
        ) : (
          <p className="text-body-sm text-mist">Nenhum anime em lançamento.</p>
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
            hrefFor={(p) => `/lancamentos?page=${p}`}
          />
        </>
      )}
    </div>
  );
}
