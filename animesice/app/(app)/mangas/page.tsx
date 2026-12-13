import Link from "next/link";
import type { Metadata } from "next";
import { serverFetchJson } from "@/lib/api-server";
import type {
  LatestChapter,
  Manga,
  MangaCatalog,
} from "@/features/manga/types";
import { MangaCard } from "@/features/manga/MangaCard";
import { ContinueReadingRail } from "@/features/manga/ContinueReadingRail";
import { LatestChaptersSection } from "@/features/manga/LatestChaptersSection";
import { PageTitle } from "@/components/ui/PageTitle";
import { Pagination } from "@/components/ui/Pagination";
import { SearchField } from "@/components/ui/SearchField";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionLabel } from "@/components/common/SectionLabel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mangás — AnimeSice",
  description: "Descubra mangás, acompanhe capítulos e continue sua leitura.",
};

const viz = "https://www.viz.com/shonenjump/bleach-chapter-1/chapter/5829";
const shueisha = "https://shonenjumpplus.com/episode/10833519556325021930";

export default async function MangasPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    genre?: string;
    language?: string;
    status?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const p = await searchParams;
  const validStatus = ["ONGOING", "COMPLETED", "HIATUS", "CANCELLED"];
  const validSort = ["updated", "popular", "title"];
  const requestedPage = Number(p.page);
  const safePage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const filters = {
    q: p.q?.trim() || undefined,
    genre: p.genre?.trim() || undefined,
    language: p.language?.trim() || undefined,
    status: validStatus.includes(p.status || "") ? p.status : undefined,
    sort: validSort.includes(p.sort || "") ? p.sort : "updated",
    page: String(safePage),
  };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) query.set(key, value);
  // Feed de capítulos recentes só na visão padrão (sem filtros q/genre/
  // language/status e na primeira página); buscado em paralelo com o
  // catálogo para não virar waterfall depois do SSR do catálogo.
  const showLatestChapters =
    !filters.q &&
    !filters.genre &&
    !filters.language &&
    !filters.status &&
    safePage === 1;
  const [catalog, latestChapters] = await Promise.all([
    serverFetchJson<MangaCatalog>(`/mangas${query.size ? `?${query}` : ""}`, {
      cache: "no-store",
    }),
    showLatestChapters
      ? serverFetchJson<LatestChapter[]>("/mangas/latest-chapters?limit=12", {
          cache: "no-store",
        })
      : Promise.resolve(null),
  ]);
  // `serverFetchJson` nunca lança: falha de rede/HTTP vira `null`.
  const failed = catalog === null;
  const mangas: Manga[] = catalog?.items ?? [];
  const totalPages = Math.max(
    1,
    Math.ceil((catalog?.total ?? 0) / (catalog?.pageSize || 24)),
  );
  const page = catalog?.page || safePage;
  const showBleach =
    !filters.genre &&
    !filters.language &&
    !filters.status &&
    safePage === 1 &&
    (!filters.q || /bleach/i.test(filters.q));
  const hasActiveFilters = Boolean(
    filters.q ||
    filters.genre ||
    filters.language ||
    filters.status ||
    filters.sort !== "updated",
  );
  const hasRestrictiveFilters = Boolean(
    filters.q || filters.genre || filters.language || filters.status,
  );
  const hrefForPage = (target: number) => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.genre) params.set("genre", filters.genre);
    if (filters.language) params.set("language", filters.language);
    if (filters.status) params.set("status", filters.status);
    params.set("sort", filters.sort ?? "updated");
    params.set("page", String(target));
    return `/mangas?${params.toString()}`;
  };
  const currentHref = query.size ? `/mangas?${query.toString()}` : "/mangas";
  return (
    <div className="mx-auto max-w-shelf px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-5 text-caption text-mist">
        <Link href="/inicio">Início</Link> / Mangás
      </nav>
      <header className="mb-6">
        <PageTitle
          text="Mangás"
          badge={failed ? undefined : `${catalog?.total ?? 0} títulos`}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl font-sans text-body-sm text-mist">
            Descubra mangás, acompanhe capítulos e continue sua leitura.
          </p>
          <Link href="/biblioteca-mangas" className="btn-ghost min-h-11">
            Minha biblioteca de mangás
          </Link>
        </div>
      </header>
      <form
        method="get"
        action="/mangas"
        className="mb-6 grid grid-cols-2 gap-3 border border-hairline bg-panel p-3 sm:p-4 md:grid-cols-4 lg:grid-cols-7"
      >
        <SearchField
          name="q"
          defaultValue={filters.q ?? ""}
          placeholder="Buscar título"
          aria-label="Buscar mangá"
          containerClassName="col-span-2 min-w-0 md:col-span-4 lg:col-span-2"
        />
        <select
          aria-label="Status da obra"
          name="status"
          defaultValue={filters.status}
          className="field min-h-11 min-w-0"
        >
          <option value="">Todos os status</option>
          <option value="ONGOING">Em andamento</option>
          <option value="COMPLETED">Concluído</option>
          <option value="HIATUS">Em hiato</option>
          <option value="CANCELLED">Cancelado</option>
        </select>
        <select
          aria-label="Gênero"
          name="genre"
          defaultValue={filters.genre}
          className="field min-h-11 min-w-0"
        >
          <option value="">Todos os gêneros</option>
          {catalog?.genres.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Idioma"
          name="language"
          defaultValue={filters.language}
          className="field min-h-11 min-w-0"
        >
          <option value="">Todos os idiomas</option>
          {catalog?.languages.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Ordenar por"
          name="sort"
          defaultValue={filters.sort}
          className="field min-h-11 min-w-0"
        >
          <option value="updated">Recentes</option>
          <option value="popular">Populares</option>
          <option value="title">Título</option>
        </select>
        <button
          type="submit"
          className="btn-ice col-span-2 min-h-11 w-full md:col-span-4 md:w-auto md:justify-self-end lg:col-span-1 lg:w-full lg:justify-self-stretch"
        >
          Aplicar filtros
        </button>
        {hasActiveFilters && (
          <Link
            href="/mangas"
            className="col-span-2 inline-flex min-h-11 items-center justify-self-start font-sans text-body-sm text-mist underline hover:text-ice md:col-span-4 lg:col-span-7"
          >
            Limpar filtros
          </Link>
        )}
      </form>
      {failed ? (
        <p
          role="alert"
          className="mb-6 border border-signal/40 bg-signal-dim p-4 font-sans text-body-sm text-signal"
        >
          O catálogo de mangás está temporariamente indisponível.{" "}
          <Link href={currentHref} className="underline hover:text-snow">
            Tentar novamente
          </Link>
        </p>
      ) : mangas.length === 0 ? (
        hasRestrictiveFilters ? (
          <EmptyState
            variant="compact"
            text="Nenhum mangá encontrado."
            action={
              <Link
                href="/mangas"
                className="font-sans text-body-sm text-ice hover:opacity-70"
              >
                Limpar filtros
              </Link>
            }
          />
        ) : (
          <EmptyState
            variant="compact"
            text="Ainda não há mangás disponíveis."
          />
        )
      ) : (
        <section aria-label="Catálogo de mangás">
          <h2 className="sr-only">Catálogo</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {mangas.map((m, i) => (
              <MangaCard
                key={m.slug}
                manga={m}
                priority={i < 4}
                spotlight={false}
                variant="standard"
              />
            ))}
          </div>
        </section>
      )}
      <Pagination page={page} totalPages={totalPages} hrefFor={hrefForPage} />
      <div className="mt-8">
        <ContinueReadingRail />
      </div>
      {showLatestChapters && (
        <LatestChaptersSection items={latestChapters} className="mt-8 mb-8" />
      )}
      {showBleach && (
        <section
          aria-labelledby="external-reading"
          className="mt-8 border-y border-r border-hairline border-l-2 border-l-ice bg-panel p-4 sm:p-6"
        >
          <SectionLabel id="external-reading" className="mb-4">
            Leitura oficial externa
          </SectionLabel>
          <p className="font-display text-display-lg text-snow">BLEACH</p>
          <p className="mt-1 font-mono text-caption text-mist">
            Fora do catálogo interno
          </p>
          <p className="mt-1 font-sans text-body-sm text-mist">Tite Kubo</p>
          <p className="mt-5 max-w-2xl font-sans text-body-sm text-mist">
            A disponibilidade pode variar conforme sua região e as regras de
            cada plataforma. A leitura acontece no site oficial; capítulos lidos
            fora do AnimeSice não sincronizam progresso nesta biblioteca.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a
              href={viz}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost min-h-11"
            >
              Ler capítulo 1 em inglês · VIZ ↗{" "}
              <span className="sr-only">(abre em nova aba)</span>
            </a>
            <a
              href={shueisha}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost min-h-11"
            >
              Ler capítulo 1 em japonês · Shueisha ↗{" "}
              <span className="sr-only">(abre em nova aba)</span>
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
