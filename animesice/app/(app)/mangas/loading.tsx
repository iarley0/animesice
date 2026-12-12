export default function MangasLoading() {
  return (
    <section
      aria-label="Carregando catálogo de mangás"
      aria-busy="true"
      className="mx-auto max-w-shelf px-4 py-8"
    >
      <p role="status" className="sr-only">
        Carregando catálogo de mangás
      </p>
      <div className="mb-5 h-4 w-36 animate-pulse rounded bg-white/10" />
      <div className="mb-7 h-9 w-48 animate-pulse rounded bg-white/10" />
      <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:gap-3 sm:p-4 lg:grid-cols-7">
        <div className="col-span-2 h-11 animate-pulse rounded-lg bg-white/10 lg:col-span-2" />
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="h-11 animate-pulse rounded-lg bg-white/10"
          />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="flex min-h-44 animate-pulse overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]"
          >
            <div className="w-28 shrink-0 bg-white/10 sm:w-36" />
            <div className="flex-1 space-y-3 p-4">
              <div className="h-5 w-3/4 rounded bg-white/10" />
              <div className="h-3 w-full rounded bg-white/10" />
              <div className="h-3 w-5/6 rounded bg-white/10" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
