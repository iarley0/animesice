import Link from "next/link";
import type { Metadata } from "next";
import { serverFetchJson } from "@/lib/api-server";
import { API_URL } from "@/lib/api";
import type { Manga, MangaCatalog } from "@/features/manga/types";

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
  const catalog = await serverFetchJson<MangaCatalog>(
    `/mangas${query.size ? `?${query}` : ""}`,
    { cache: "no-store" },
  );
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
  return (
    <div className="mx-auto max-w-shelf px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-5 text-caption text-mist">
        <Link href="/inicio">Início</Link> / Mangás
      </nav>
      <header className="mb-7">
        <p className="mb-2 text-caption text-ice">
          Histórias para ler no seu ritmo
        </p>
        <h1 className="shelf-label">
          Mangás{" "}
          <span className="shelf-label-data">{catalog?.total ?? ""}</span>
        </h1>
        <Link
          href="/biblioteca-mangas"
          className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-white/20 px-4 text-sm text-ice hover:border-ice"
        >
          Minha biblioteca de mangás
        </Link>
      </header>
      <form
        className="mb-6 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:mb-8 sm:gap-3 sm:p-4 lg:grid-cols-7"
        action="/mangas"
      >
        <label className="col-span-2 lg:col-span-2">
          <span className="sr-only">Buscar mangá</span>
          <input
            name="q"
            defaultValue={p.q}
            placeholder="Buscar título"
            className="min-h-11 w-full rounded-lg border border-white/15 bg-black/30 px-4 text-ice placeholder:text-mist focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
          />
        </label>
        <select
          aria-label="Status da obra"
          name="status"
          defaultValue={filters.status}
          className="min-h-11 w-full rounded-lg border border-white/15 bg-[#111] px-2 text-sm text-ice sm:px-3"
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
          defaultValue={p.genre}
          className="min-h-11 w-full rounded-lg border border-white/15 bg-[#111] px-2 text-sm text-ice sm:px-3"
        >
          <option value="">Todos os gêneros</option>
          {catalog?.genres.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Idioma"
          name="language"
          defaultValue={p.language}
          className="min-h-11 w-full rounded-lg border border-white/15 bg-[#111] px-2 text-sm text-ice sm:px-3"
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
          className="min-h-11 w-full rounded-lg border border-white/15 bg-[#111] px-2 text-sm text-ice sm:px-3"
        >
          <option value="updated">Recentes</option>
          <option value="popular">Populares</option>
          <option value="title">Título</option>
        </select>
        <button className="col-span-2 min-h-11 rounded-lg bg-ice px-4 font-semibold text-ink lg:col-span-1">
          Aplicar filtros
        </button>
      </form>
      {mangas.length > 0 && (
        <section aria-label="Catálogo de mangás">
          <h2 className="mb-4 text-xl font-semibold">Catálogo</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mangas.map((m) => (
              <Link
                key={m.slug}
                href={`/mangas/${m.slug}`}
                className="group flex min-h-44 overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] hover:border-ice/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
              >
                <img
                  src={
                    m.coverUrl
                      ? m.coverUrl.startsWith("/")
                        ? `${API_URL.replace(/\/api$/, "")}${m.coverUrl}`
                        : m.coverUrl
                      : "/images/manga-placeholder.svg"
                  }
                  alt={
                    m.coverUrl
                      ? `Capa de ${m.title}`
                      : `Capa indisponível para ${m.title}`
                  }
                  loading="lazy"
                  className="w-28 shrink-0 object-cover sm:w-36"
                />
                <div className="p-4">
                  <span className="text-lg font-semibold text-ice group-hover:underline">
                    {m.title}
                  </span>
                  <p className="mt-2 line-clamp-3 text-sm text-mist">
                    {m.synopsis}
                  </p>
                  <p className="mt-3 text-xs text-mist">
                    {m.author || "Autor desconhecido"} ·{" "}
                    {{
                      ONGOING: "Em andamento",
                      COMPLETED: "Concluído",
                      HIATUS: "Em hiato",
                      CANCELLED: "Cancelado",
                    }[m.status]}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {mangas.length === 0 && (
        <p className="mb-6 text-mist">
          {catalog
            ? "Nenhum mangá do catálogo interno corresponde à busca."
            : "O catálogo interno está temporariamente indisponível."}
        </p>
      )}
      {showBleach && (
        <section
          aria-labelledby="external-reading"
          className="mt-8 rounded-2xl border border-violet-300/30 bg-gradient-to-br from-violet-950/50 to-black p-6 sm:p-8"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-violet-200">
                Links das editoras
              </p>
              <h2
                id="external-reading"
                className="mt-2 text-2xl font-bold text-white"
              >
                Leitura oficial externa
              </h2>
            </div>
            <span className="rounded-full border border-violet-200/30 px-3 py-1 text-xs text-violet-100">
              Fora do catálogo interno
            </span>
          </div>
          <div className="border-l-2 border-violet-300/70 py-2 pl-5">
            <p className="text-3xl font-black tracking-[0.16em] text-white">
              BLEACH
            </p>
            <p className="mt-1 text-sm text-violet-100">Tite Kubo</p>
          </div>
          <p className="mt-5 max-w-2xl text-sm leading-6 text-white/75">
            A disponibilidade pode variar conforme sua região e as regras de
            cada plataforma. A leitura acontece no site oficial; capítulos lidos
            fora do AnimeSice não sincronizam progresso nesta biblioteca.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a
              href={viz}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-lg bg-white px-5 font-semibold text-black hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              Ler capítulo 1 em inglês · VIZ ↗{" "}
              <span className="sr-only">(abre em nova aba)</span>
            </a>
            <a
              href={shueisha}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/25 px-5 font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              Ler capítulo 1 em japonês · Shueisha ↗{" "}
              <span className="sr-only">(abre em nova aba)</span>
            </a>
          </div>
        </section>
      )}
      {mangas.length > 0 && totalPages > 1 && (
        <nav aria-label="Paginação" className="mt-8 flex justify-center gap-3">
          <Link
            aria-disabled={page <= 1}
            className="rounded border border-white/20 px-4 py-2 text-ice aria-disabled:pointer-events-none aria-disabled:opacity-40"
            href={`/mangas?${new URLSearchParams({ ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)), page: String(Math.max(1, page - 1)) })}`}
          >
            Anterior
          </Link>
          <span className="px-3 py-2 text-mist">
            {page} / {totalPages}
          </span>
          <Link
            aria-disabled={page >= totalPages}
            className="rounded border border-white/20 px-4 py-2 text-ice aria-disabled:pointer-events-none aria-disabled:opacity-40"
            href={`/mangas?${new URLSearchParams({ ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)), page: String(Math.min(totalPages, page + 1)) })}`}
          >
            Próxima
          </Link>
        </nav>
      )}
    </div>
  );
}
