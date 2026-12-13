/**
 * Skeleton do catálogo de mangás — espelho da estrutura real da página
 * (breadcrumb/título, barra de filtros e grade de retratos 2:3) usando a
 * classe `.skeleton` compartilhada. Hero/rails da home (F4e) espelham as
 * medidas reais das seções em `inicio/page.tsx`.
 */
/**
 * Skeleton do detalhe da obra — espelho do header real (capa retrato,
 * título/status, ações), do placar de fatos e de 4 linhas de capítulo.
 */
export function MangaDetailSkeleton() {
  return (
    <article
      aria-label="Carregando detalhes do mangá"
      aria-busy="true"
      className="mx-auto max-w-shelf px-4 py-8"
    >
      <p role="status" className="sr-only">
        Carregando detalhes do mangá
      </p>
      <div className="skeleton mb-5 h-4 w-24" aria-hidden="true" />
      <div className="flex flex-col gap-5 md:grid md:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
        <div className="flex gap-4 sm:gap-5 md:contents" aria-hidden="true">
          <div
            className="skeleton aspect-[2/3] w-28 shrink-0 sm:w-36 md:w-[200px] lg:w-[240px]"
            style={{ aspectRatio: "2 / 3" }}
          />
          <div className="min-w-0 flex-1">
            <div className="skeleton mb-3 h-4 w-32" />
            <div className="skeleton h-9 w-3/4 max-w-md" />
            <div className="skeleton mt-3 h-4 w-1/2 max-w-xs" />
          </div>
        </div>
        <div
          className="flex flex-col gap-2 sm:flex-row sm:items-center md:col-start-2"
          aria-hidden="true"
        >
          <div className="skeleton h-11 w-full sm:w-44" />
          <div className="skeleton h-11 w-36" />
          <div className="skeleton h-11 w-40" />
        </div>
      </div>
      <div
        className="mt-8 grid grid-cols-2 gap-4 border-y border-hairline bg-panel px-4 py-4 md:grid-cols-4"
        aria-hidden="true"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index}>
            <div className="skeleton h-3 w-16" />
            <div className="skeleton mt-2 h-4 w-24" />
          </div>
        ))}
      </div>
      <div className="mt-10" aria-hidden="true">
        <div className="skeleton mb-4 h-5 w-40" />
        <div className="divide-y divide-hairline border-y border-hairline">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex min-h-[72px] items-center gap-3 px-3 py-3 md:min-h-16"
            >
              <div className="skeleton h-4 flex-1" />
              <div className="skeleton h-4 w-24 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}

/**
 * Skeleton da grade da biblioteca — seis retratos 2:3 na mesma grade do
 * conteúdo real, exibidos enquanto auth/fetch resolvem (sem flash de vazio).
 */
export function MangaLibrarySkeleton() {
  return (
    <div aria-label="Carregando biblioteca de mangás" aria-busy="true">
      <p role="status" className="sr-only">
        Carregando biblioteca de mangás
      </p>
      <div
        className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        aria-hidden="true"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="min-w-0">
            <div className="skeleton" style={{ aspectRatio: "2 / 3" }} />
            <div className="skeleton mt-2 h-4 w-3/4" />
            <div className="skeleton mt-1.5 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function MangasCatalogSkeleton() {
  return (
    <section
      aria-label="Carregando catálogo de mangás"
      aria-busy="true"
      className="mx-auto max-w-shelf px-4 py-8"
    >
      <p role="status" className="sr-only">
        Carregando catálogo de mangás
      </p>
      <div className="skeleton mb-5 h-4 w-36" aria-hidden="true" />
      <div className="skeleton mb-4 h-9 w-52" aria-hidden="true" />
      <div
        className="mb-6 flex items-center justify-between gap-3"
        aria-hidden="true"
      >
        <div className="skeleton h-4 w-64 max-w-[60%]" />
        <div className="skeleton h-11 w-44 shrink-0" />
      </div>
      <div
        className="mb-6 grid grid-cols-2 gap-3 border border-hairline bg-panel p-3 sm:p-4 md:grid-cols-4 lg:grid-cols-7"
        aria-hidden="true"
      >
        <div className="skeleton col-span-2 h-11 md:col-span-4 lg:col-span-2" />
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="skeleton h-11 min-w-0" />
        ))}
        <div className="skeleton col-span-2 h-11 md:col-span-4 lg:col-span-1" />
      </div>
      <div
        className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        aria-hidden="true"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="min-w-0">
            <div className="skeleton" style={{ aspectRatio: "2 / 3" }} />
            <div className="skeleton mt-2 h-4 w-3/4" />
            <div className="skeleton mt-1.5 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * Skeleton do MangaHero da home — mesma grade/medidas do hero real
 * (capa 96/128/160/192 2:3, áreas cover/ident/details, padding/gap
 * 16/20/24/32) e mesma margem inferior `mb-8` da seção, para o conteúdo
 * real ocupar o lugar sem salto de layout.
 */
export function MangaHeroSkeleton() {
  return (
    <section
      aria-label="Carregando destaque de mangá"
      aria-busy="true"
      className="mb-8 overflow-hidden border border-hairline bg-panel"
    >
      <p role="status" className="sr-only">
        Carregando destaque de mangá
      </p>
      <div
        aria-hidden="true"
        className="relative grid grid-cols-[6rem_minmax(0,1fr)] gap-4 p-4 [grid-template-areas:'cover_ident'_'details_details'] sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-5 sm:p-5 sm:[grid-template-areas:'cover_ident'_'cover_details'] md:grid-cols-[10rem_minmax(0,1fr)] md:gap-6 md:p-6 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8 lg:p-8"
      >
        <div
          className="skeleton col-start-1 row-start-1 w-24 shrink-0 self-start [grid-area:cover] sm:row-span-2 sm:w-32 md:w-40 lg:w-48"
          style={{ aspectRatio: "2 / 3" }}
        />
        <div className="min-w-0 [grid-area:ident] col-start-2 row-start-1">
          <div className="skeleton mb-2 h-4 w-36 sm:mb-3" />
          <div className="skeleton h-8 w-3/4 max-w-md sm:h-9 lg:h-11" />
          <div className="skeleton mt-2 h-4 w-40" />
        </div>
        <div className="min-w-0 [grid-area:details] col-span-2 row-start-2 sm:col-span-1 sm:col-start-2">
          <div className="max-w-xl space-y-2">
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-11/12" />
            <div className="skeleton h-4 w-2/3" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <div className="skeleton h-6 w-16" />
            <div className="skeleton h-6 w-20" />
            <div className="skeleton h-6 w-14" />
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <div className="skeleton h-11 w-36 flex-1 sm:flex-initial" />
            <div className="skeleton h-11 w-36 flex-1 sm:flex-initial" />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Skeleton do rail "Mangás em alta" — rótulo `mb-4` (16px) e cards na
 * largura real do rail (148px, 164px em sm) com capa 2:3, mesma margem
 * `mb-8` do `Reveal` real.
 */
export function MangaTrendingRailSkeleton() {
  return (
    <section
      aria-label="Carregando mangás em alta"
      aria-busy="true"
      className="mb-8"
    >
      <p role="status" className="sr-only">
        Carregando mangás em alta
      </p>
      <div aria-hidden="true">
        <div className="skeleton mb-4 h-5 w-44" />
        <div className="flex gap-3 overflow-hidden pb-2">
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="w-[148px] shrink-0 sm:w-[164px]"
            >
              <div className="skeleton" style={{ aspectRatio: "2 / 3" }} />
              <div className="skeleton mt-2 h-4 w-3/4" />
              <div className="skeleton mt-1.5 h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Skeleton da grade "Últimos capítulos de mangá" — mesma grade do feed
 * real (2/3/4/6 colunas, `gap-3`) com 12 capas 2:3 e linhas de título/
 * capítulo/rodapé, mesma margem `mb-8` da seção real.
 */
export function MangaLatestChaptersSkeleton() {
  return (
    <section
      aria-label="Carregando últimos capítulos de mangá"
      aria-busy="true"
      className="mb-8"
    >
      <p role="status" className="sr-only">
        Carregando últimos capítulos de mangá
      </p>
      <div aria-hidden="true">
        <div className="skeleton mb-4 h-5 w-56" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="min-w-0">
              <div className="skeleton" style={{ aspectRatio: "2 / 3" }} />
              <div className="skeleton mt-2 h-4 w-3/4" />
              <div className="skeleton mt-1.5 h-3 w-1/2" />
              <div className="skeleton mt-2 h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
