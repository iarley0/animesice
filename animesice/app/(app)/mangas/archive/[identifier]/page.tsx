"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import {
  fetchArchiveComic,
  type ArchiveComic,
} from "@/features/manga/archive-org";
import { PageTitle } from "@/components/ui/PageTitle";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ArchiveMangaReaderPage({
  params,
}: {
  params: { identifier: string };
}) {
  const [comic, setComic] = useState<ArchiveComic | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchArchiveComic(params.identifier)
      .then((item) => {
        if (active) setComic(item);
      })
      .catch(() => {
        if (active) setComic(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.identifier]);

  if (loading) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-8">
        <nav aria-label="Breadcrumb" className="mb-5 text-caption text-mist">
          <Link href="/inicio">Início</Link> /{" "}
          <Link href="/mangas">Mangás</Link> / Leitura externa
        </nav>
        <p className="font-sans text-body-sm text-mist">
          Carregando leitor oficial...
        </p>
      </div>
    );
  }

  if (!comic) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-8">
        <nav aria-label="Breadcrumb" className="mb-5 text-caption text-mist">
          <Link href="/inicio">Início</Link> /{" "}
          <Link href="/mangas">Mangás</Link> / Leitura externa
        </nav>
        <EmptyState
          variant="compact"
          text="HQ externa não encontrada."
          action={
            <Link
              href="/mangas"
              className="font-sans text-body-sm text-ice hover:opacity-70"
            >
              Voltar para Mangás
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shelf px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-5 text-caption text-mist">
        <Link href="/inicio">Início</Link> /{" "}
        <Link href="/mangas">Mangás</Link> / {comic.title}
      </nav>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 font-mono text-caption uppercase tracking-wider text-ice">
            {comic.sourceLabel}
          </p>
          <PageTitle text={comic.title} />
          <p className="mt-1 max-w-2xl font-sans text-body-sm text-mist">
            {comic.synopsis}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/mangas" className="btn-ghost min-h-11">
            ← Mangás
          </Link>
          <a
            href={comic.detailsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ice min-h-11"
          >
            Abrir no Archive.org
          </a>
        </div>
      </header>
      <div className="overflow-hidden border border-hairline bg-panel">
        <iframe
          src={comic.embedUrl}
          title={`Visualizador oficial do Internet Archive: ${comic.title}`}
          className="h-[75vh] min-h-[520px] w-full border-0"
          allowFullScreen
          loading="lazy"
        />
      </div>
      <p className="mt-3 font-sans text-caption text-mist">
        Se o visualizador não carregar no seu navegador,{" "}
        <a
          href={comic.detailsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-ice underline hover:opacity-80"
        >
          abra a HQ diretamente no Archive.org
        </a>
        .
      </p>
    </div>
  );
}
