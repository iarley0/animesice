"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "@/runtime/image";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import {
  LOCAL_WATCH_HISTORY_EVENT,
  LOCAL_WATCH_HISTORY_KEY,
  LOCAL_WATCH_HISTORY_SYNCED_EVENT,
  listLocalContinueWatching,
  removeLocalWatchHistory,
  toContinueWatchingItem,
} from "@/lib/local-watch-history";
import type { ContinueWatchingItem } from "@/types";
import { safeImageSrc } from "@/lib/url";
import { blur } from "@/lib/blur";
import { SpotlightCard } from "@/components/core/SpotlightCard";
import { useToast } from "@/components/common/ToastProvider";
import { ClickSpark } from "@/components/core/ClickSpark";
import { Modal } from "@/components/common/Modal";

export function ContinueWatchingRail() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const pathname = usePathname();
  const [items, setItems] = useState<ContinueWatchingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<ContinueWatchingItem | null>(null);

  const fetchContinue = useCallback((signal?: AbortSignal) => {
    return api.getContinueWatching(12, signal)
      .then((data) => {
        setItems(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const loadLocalContinue = useCallback(() => {
    setItems(listLocalContinueWatching().map(toContinueWatchingItem));
    setLoading(false);
  }, []);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const {
      anime: { slug },
      episode: { number },
      episodeId,
    } = pendingDelete;
    if (!user) {
      const updated = removeLocalWatchHistory(slug, number)
        .filter((entry) => !entry.completed && entry.progress > 0)
        .map(toContinueWatchingItem);
      setItems(updated);
      toast("Removido do histórico", "success");
      setPendingDelete(null);
      return;
    }
    try {
      await api.deleteWatchHistory(slug, number);
      toast("Removido do histórico", "success");
      setItems((prev) => prev.filter((item) => item.episodeId !== episodeId));
    } catch (e) {
      toast(
        e instanceof ApiError ? e.message : "Erro ao remover do histórico",
        "error",
      );
    } finally {
      setPendingDelete(null);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      loadLocalContinue();
      const onLocalChange = () => loadLocalContinue();
      const onStorage = (event: StorageEvent) => {
        if (event.key === LOCAL_WATCH_HISTORY_KEY || event.key === null) {
          loadLocalContinue();
        }
      };
      window.addEventListener(LOCAL_WATCH_HISTORY_EVENT, onLocalChange);
      window.addEventListener("storage", onStorage);
      return () => {
        window.removeEventListener(LOCAL_WATCH_HISTORY_EVENT, onLocalChange);
        window.removeEventListener("storage", onStorage);
      };
    }
    const ac = new AbortController();
    setLoading(true);
    fetchContinue(ac.signal);
    const onSynced = () => {
      fetchContinue(ac.signal);
    };
    window.addEventListener(LOCAL_WATCH_HISTORY_SYNCED_EVENT, onSynced);
    return () => {
      ac.abort();
      window.removeEventListener(LOCAL_WATCH_HISTORY_SYNCED_EVENT, onSynced);
    };
  }, [authLoading, user, pathname, fetchContinue, loadLocalContinue]);

  // Prefetch dos 3 primeiros itens — aquece o cache do backend para
  // que a próxima navegação já tenha o vídeo pronto.
  useEffect(() => {
    if (items.length === 0) return;
    const top3 = items.slice(0, 3);
    for (const item of top3) {
      const cached = api._sourceCache.get(item.anime.slug, item.episode.number);
      if (!cached) {
        api.streamSourceAsync(item.anime.slug, item.episode.number).catch(() => {});
      }
    }
  }, [items]);

  if (authLoading || loading || items.length === 0) return null;

  return (
    <section className="mb-8" aria-labelledby="rail-continue">
      <h2 id="rail-continue" className="shelf-label">
        Continue assistindo{" "}
        <span className="shelf-label-data">{items.length}</span>
      </h2>
      {!user && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-hairline bg-panel px-3 py-2">
          <p className="text-body-sm text-mist">
            Salvo neste dispositivo — entre para sincronizar em qualquer lugar
          </p>
          <Link
            href="/entrar"
            className="inline-flex min-h-11 shrink-0 items-center rounded-sm border border-ice/40 px-3 font-mono text-caption font-medium text-ice transition-colors hover:border-ice hover:bg-ice/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice motion-reduce:transition-none"
          >
            Entrar
          </Link>
        </div>
      )}
      <div className="-mx-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
        <div className="flex gap-3 snap-x">
          {items.map((item, i) => {
            const progressPercent = item.duration
              ? Math.min((item.progress / item.duration) * 100, 100)
              : 0;
            const thumb = safeImageSrc(
              item.episode.thumbnailUrl,
              item.anime.slug,
              item.episode.number,
            );
            return (
              <SpotlightCard
                key={item.episodeId}
                className="group/card h-full w-[80vw] shrink-0 snap-start sm:w-[200px]"
              >
              <Link
                href={`/animes/${item.anime.slug}/${item.episode.number}`}
                className="group block overflow-hidden bg-panel"
              >
                <div className="relative overflow-hidden bg-panel" style={{ aspectRatio: "16 / 9" }}>
                  {thumb ? (
                    <Image
                      src={thumb}
                      alt={item.anime.title}
                      fill
                      sizes="(max-width: 480px) 80vw, 200px"
                      priority={i < 2}
                      placeholder="blur"
                      blurDataURL={blur.landscape}
                      className="object-cover opacity-90 transition-opacity group-hover:opacity-100"
                      quality={80}
                    />
                  ) : (
                    <div className="absolute inset-0 bg-hairline" />
                  )}
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-hairline">
                    <div
                      className="h-full bg-ice"
                      style={{ width: `${progressPercent}%` }}
                      role={progressPercent > 0 ? "progressbar" : undefined}
                      aria-label={progressPercent > 0 ? `Progresso do episódio ${item.episode.number}` : undefined}
                      aria-valuemin={progressPercent > 0 ? 0 : undefined}
                      aria-valuemax={progressPercent > 0 ? 100 : undefined}
                      aria-valuenow={progressPercent > 0 ? Math.round(progressPercent) : undefined}
                    />
                  </div>
                </div>
                <span className="mt-1.5 line-clamp-1 block font-sans text-body-sm font-medium text-snow transition-colors group-hover:text-ice">
                  {item.anime.title}
                </span>
                <p className="font-mono text-caption text-mist">
                  EP {item.episode.number}
                  {progressPercent > 0 && (
                    <span> · {Math.round(progressPercent)}% assistido</span>
                  )}
                </p>
              </Link>
              <ClickSpark
                sparkSize={6}
                sparkRadius={12}
                sparkCount={6}
                duration={250}
                className="absolute right-1 top-1 z-10"
              >
                <button
                  type="button"
                  onClick={() => setPendingDelete(item)}
                  className="flex h-11 w-11 items-center justify-center rounded-sm border border-hairline/60 bg-ink/70 text-mist-soft backdrop-blur-sm transition-colors duration-200 hover:border-ice/60 hover:bg-ink hover:text-ice"
                  aria-label={`Remover “${item.anime.title}”`}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </ClickSpark>
              </SpotlightCard>
            );
          })}
        </div>
      </div>

      <Modal
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        title="Remover do histórico?"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="btn-ghost"
            >
              Cancelar
            </button>
            <button type="button" onClick={handleConfirmDelete} className="btn-danger">
              Remover
            </button>
          </>
        }
      >
        {pendingDelete ? (
          <p className="text-body-sm text-mist">
            Tem certeza de que deseja remover{" "}
            <span className="text-ice">
              “{pendingDelete.anime.title}” (EP {pendingDelete.episode.number})
            </span>{" "}
            do seu histórico?
          </p>
        ) : null}
      </Modal>
    </section>
  );
}
