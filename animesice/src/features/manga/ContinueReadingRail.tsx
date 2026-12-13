"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { request } from "@/lib/api";
import type { MangaEntry } from "./types";
import {
  isMangaEntry,
  latestMangaProgress,
  mangaCoverUrl,
  mangaProgressPercent,
  readGuestMangaEntries,
} from "./helpers";
import { blur } from "@/lib/blur";
import { timeAgo } from "@/lib/time";
import { SpotlightCard } from "@/components/core/SpotlightCard";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import { SectionLabel } from "@/components/common/SectionLabel";
import { MangaReadingProgress } from "./MangaReadingProgress";

type ReadingItem = {
  entry: MangaEntry;
  chapterId: string;
  page: number;
  updatedAt: string;
  chapterNumber: number | null;
  pageCount: number | null;
};

/**
 * Prateleira "Continue lendo" — espelho do ContinueWatchingRail para mangás.
 * Logado: `GET /me/mangas` (mesmo endpoint da biblioteca). Visitante:
 * localStorage `animesice:manga:guest`. Sem progresso em aberto, não renderiza.
 *
 * O payload atual de `/me/mangas` enriquece cada progresso com
 * `chapter:{number,title,pageCount}`. Com isso o card mostra `Cap. {number}`
 * e a barra/% de leitura: `page` é a página atual 1-based, então o
 * percentual é `min(page,pageCount)/pageCount` (ver mangaProgressPercent).
 * Payloads antigos/mocks sem o campo caem no formato só-página, sem
 * inventar percentual.
 */
export function ContinueReadingRail() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const pathname = usePathname();
  const [items, setItems] = useState<ReadingItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setItems([]);
    if (authLoading) return;
    let active = true;
    const ac = new AbortController();
    setLoading(true);

    const toItems = (entries: MangaEntry[]): ReadingItem[] =>
      entries
        .map((entry) => {
          const latest = latestMangaProgress(entry);
          if (!latest || latest.completed) return null;
          return {
            entry,
            chapterId: latest.chapterId,
            page: latest.page,
            updatedAt: latest.updatedAt,
            chapterNumber: latest.chapter?.number ?? null,
            pageCount: latest.chapter?.pageCount ?? null,
          };
        })
        .filter((item): item is ReadingItem => item !== null)
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, 12);

    if (userId) {
      request<MangaEntry[]>("/me/mangas", { signal: ac.signal })
        .then((data) => {
          if (active) setItems(toItems(data.filter(isMangaEntry)));
        })
        .catch(() => {
          if (active) setItems([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setItems(toItems(readGuestMangaEntries()));
      setLoading(false);
    }

    return () => {
      active = false;
      ac.abort();
    };
  }, [userId, authLoading, pathname]);

  if (loading || items.length === 0) return null;

  return (
    <section className="mb-8" aria-labelledby="rail-continue-reading">
      <SectionLabel id="rail-continue-reading" className="mb-4">
        Continue lendo <span className="shelf-label-data">{items.length}</span>
      </SectionLabel>
      <div
        role="region"
        aria-label="Continue lendo"
        tabIndex={0}
        className="scrollbar-none -mx-4 snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice/60"
      >
        <div className="flex gap-3">
          {items.map((item, i) => {
            const { manga } = item.entry;
            const percent = mangaProgressPercent(item.page, item.pageCount);
            return (
              <SpotlightCard
                key={manga.slug}
                className="group/card h-full w-[42vw] max-w-[180px] shrink-0 snap-start sm:w-[180px]"
              >
                <Link
                  href={`/mangas/${encodeURIComponent(manga.slug)}/ler/${encodeURIComponent(item.chapterId)}`}
                  className="group block bg-panel"
                >
                  <div className="card-scan relative overflow-hidden bg-panel" style={{ aspectRatio: "2 / 3" }}>
                    {manga.coverUrl ? (
                      <AdaptiveImage
                        src={mangaCoverUrl(manga.coverUrl)}
                        alt={`Capa de ${manga.title}`}
                        fill
                        sizes="(max-width: 480px) 42vw, 180px"
                        priority={i < 2}
                        placeholder="blur"
                        blurDataURL={blur.portrait}
                        className="object-cover opacity-90 transition-opacity duration-500 ease-out group-hover:opacity-100"
                        quality={80}
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- SVG local: next/image recusaria otimizar
                      <img
                        src={mangaCoverUrl(null)}
                        alt={`Capa indisponível para ${manga.title}`}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <span className="mt-1.5 line-clamp-1 block font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
                    {manga.title}
                  </span>
                  <p className="font-mono text-caption text-mist">
                    {item.chapterNumber !== null && (
                      <span>Cap. {item.chapterNumber} · </span>
                    )}
                    Página {item.page}
                    {percent !== null && <span> · {percent}%</span>}
                    {item.updatedAt && <span> · {timeAgo(item.updatedAt)}</span>}
                  </p>
                  <MangaReadingProgress
                    page={item.page}
                    pageCount={item.pageCount}
                    title={manga.title}
                    className="mt-1.5"
                  />
                </Link>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default ContinueReadingRail;
