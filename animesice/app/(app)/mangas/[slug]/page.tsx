import Link from "next/link";
import { notFound } from "next/navigation";
import { serverFetchJson } from "@/lib/api-server";
import type { Chapter, Manga } from "@/features/manga/types";
import MangaLibraryActions from "@/features/manga/MangaLibraryActions";
import { API_URL } from "@/lib/api";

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
  return (
    <article className="mx-auto max-w-shelf px-4 py-8">
      <Link href="/mangas" className="text-sm text-ice underline">
        ← Mangás
      </Link>
      <header className="mt-6 grid gap-6 sm:grid-cols-[220px_1fr]">
        <img
          src={
            manga.coverUrl?.startsWith("/")
              ? `${API_URL.replace(/\/api$/, "")}${manga.coverUrl}`
              : manga.coverUrl || "/images/manga-placeholder.svg"
          }
          alt={
            manga.coverUrl
              ? `Capa de ${manga.title}`
              : `Capa indisponível para ${manga.title}`
          }
          className="w-full rounded-xl object-cover sm:max-w-[220px]"
        />
        <div>
          <h1 className="text-3xl font-bold text-ice">{manga.title}</h1>
          <MangaLibraryActions manga={manga} chapters={manga.chapters} />
          {manga.alternativeTitles.length > 0 && (
            <p className="mt-2 text-sm text-mist">
              Também conhecido como: {manga.alternativeTitles.join(" · ")}
            </p>
          )}
          <p className="mt-4 whitespace-pre-line leading-7">{manga.synopsis}</p>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <dt className="text-mist">Autor</dt>
            <dd>{manga.author || "—"}</dd>
            <dt className="text-mist">Arte</dt>
            <dd>{manga.artist || "—"}</dd>
            <dt className="text-mist">Status</dt>
            <dd>
              {
                {
                  ONGOING: "Em andamento",
                  COMPLETED: "Concluído",
                  HIATUS: "Em hiato",
                  CANCELLED: "Cancelado",
                }[manga.status]
              }
            </dd>
            <dt className="text-mist">Idiomas</dt>
            <dd>{manga.languages.join(", ") || "—"}</dd>
            <dt className="text-mist">Gêneros</dt>
            <dd>{manga.genres.join(", ") || "—"}</dd>
            <dt className="text-mist">Créditos</dt>
            <dd>{manga.credits || "—"}</dd>
            <dt className="text-mist">Licença</dt>
            <dd>{manga.license || "—"}</dd>
          </dl>
          {manga.sourceUrl && (
            <a
              href={manga.sourceUrl}
              rel="noopener noreferrer"
              target="_blank"
              className="mt-4 inline-block text-sm text-ice underline"
            >
              Fonte ↗
            </a>
          )}
        </div>
      </header>
      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-semibold">Capítulos</h2>
        {manga.chapters.length === 0 ? (
          <p className="text-mist">Ainda não há capítulos disponíveis.</p>
        ) : (
          <ol className="divide-y divide-white/10">
            {manga.chapters.map((ch) => (
              <li key={ch.id}>
                <Link
                  href={`/mangas/${encodeURIComponent(manga.slug)}/ler/${encodeURIComponent(ch.id)}`}
                  className="flex min-h-14 items-center justify-between gap-3 py-3 hover:text-ice"
                >
                  <span>
                    Capítulo {ch.number} — {ch.title}
                  </span>
                  <span className="text-sm text-mist">
                    {ch.language} · {ch.pageCount} páginas
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
