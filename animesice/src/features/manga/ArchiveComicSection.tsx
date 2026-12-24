"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { fetchArchiveComics, type ArchiveComic } from "./archive-org";

type ArchiveComicSectionProps = {
  query?: string;
  className?: string;
};

export function ArchiveComicSection({
  query,
  className = "",
}: ArchiveComicSectionProps) {
  const [comics, setComics] = useState<ArchiveComic[]>([]);

  useEffect(() => {
    let active = true;
    fetchArchiveComics(query)
      .then((items) => {
        if (active) setComics(items);
      })
      .catch(() => {
        if (active) setComics([]);
      });
    return () => {
      active = false;
    };
  }, [query]);

  if (comics.length === 0) return null;

  return (
    <section
      aria-labelledby="archive-comics-heading"
      className={className}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="archive-comics-heading"
          className="font-mono text-caption uppercase tracking-wider text-mist"
        >
          Leitura externa (Internet Archive)
        </h2>
        <span className="font-sans text-caption text-mist">
          Visualizador oficial embutido
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {comics.map((comic) => (
          <article
            key={comic.identifier}
            className="flex flex-col justify-between gap-4 border border-hairline bg-panel p-4"
          >
            <div className="space-y-1.5">
              <p className="font-mono text-caption uppercase tracking-wider text-ice">
                {comic.sourceLabel}
              </p>
              <h3 className="font-sans text-body font-semibold text-snow">
                {comic.title}
              </h3>
              <p className="font-sans text-body-sm text-mist">
                {comic.synopsis}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/mangas/archive/${encodeURIComponent(comic.identifier)}`}
                className="btn-ice min-h-11"
              >
                Ler no site
              </Link>
              <a
                href={comic.detailsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost min-h-11"
              >
                Abrir no Archive.org
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
