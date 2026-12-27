"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@/runtime/navigation";
import { API_URL, ApiError, request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { AffiliateSlot } from "@/features/affiliates/AffiliateSlot";
import type { Manga, MangaEntry } from "./types";
import "./MangaReader.css";

type Page = { url: string; width: number; height: number };
type Chapter = {
  id: string;
  number: number;
  title: string;
  language: string;
  pageCount: number;
};
type ChapterData = Chapter & { pages: Page[] };
type Preferences = {
  mode: "vertical" | "paged";
  direction: "ltr" | "rtl";
  scale: number;
};
const STORAGE = "animesice:manga:guest";
const PREFS = "animesice:manga:reader-preferences";

function mediaUrl(url: string) {
  return url.startsWith("/api/") ? `${API_URL}${url.slice(4)}` : url;
}

export default function MangaReader({
  slug,
  chapterId,
}: {
  slug: string;
  chapterId: string;
}) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [chapter, setChapter] = useState<ChapterData | null>(null);
  const [siblings, setSiblings] = useState<Chapter[]>([]);
  const [manga, setManga] = useState<Manga | null>(null);
  const [page, setPage] = useState(1);
  const [restored, setRestored] = useState(false);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [failedPages, setFailedPages] = useState<number[]>([]);
  const failedPagesRef = useRef<number[]>(failedPages);
  failedPagesRef.current = failedPages;
  const [fullscreen, setFullscreen] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [identity, setIdentity] = useState(user?.id ?? "guest");
  const interaction = useRef(false);
  const userScrollIntent = useRef(false);
  const restoringScroll = useRef(false);
  const programmaticScroll = useRef(false);
  const [error, setError] = useState("");
  const [prefs, setPrefs] = useState<Preferences>({
    mode: "vertical",
    direction: "ltr",
    scale: 100,
  });
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const root = useRef<HTMLElement>(null);
  const pageNodes = useRef(new Map<number, HTMLImageElement>());
  const touchX = useRef<number | null>(null);
  const observer = useRef<IntersectionObserver | null>(null);
  const latest = useRef({ page: 1, userId: user?.id, slug, chapterId });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false);
  const persistRef = useRef<() => void>(() => {});
  const currentPage = useCallback(
    (next: number, scroll = true, userInitiated = true) => {
      const safe = Math.max(1, Math.min(chapter?.pages.length ?? 1, next));
      if (userInitiated) interaction.current = true;
      latest.current.page = safe;
      setPage(safe);
      if (scroll && prefsRef.current.mode === "vertical")
        requestAnimationFrame(() => {
          programmaticScroll.current = true;
          pageNodes.current.get(safe)?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "instant"
              : "smooth",
            block: "start",
          });
          setTimeout(() => {
            programmaticScroll.current = false;
          }, 600);
        });
    },
    [chapter],
  );

  useEffect(() => {
    let active = true;
    request<ChapterData>(
      `/mangas/${encodeURIComponent(slug)}/chapters/${encodeURIComponent(chapterId)}`,
    )
      .then((data) => {
        if (active) {
          setChapter(data);
          request<Manga & { chapters: Chapter[] }>(
            `/mangas/${encodeURIComponent(slug)}`,
          )
            .then((manga) => {
              if (active) {
                setManga(manga);
                setSiblings(
                  manga.chapters.filter((c) => c.language === data.language),
                );
              }
            })
            .catch(() => {
              if (active)
                setError(
                  "Detalhes do mangá indisponíveis; leitura continua disponível.",
                );
            });
        }
      })
      .catch(
        (e) =>
          active &&
          setError(
            e instanceof Error
              ? e.message
              : "Não foi possível carregar o capítulo.",
          ),
      );
    return () => {
      active = false;
    };
  }, [slug, chapterId]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PREFS);
      if (saved) setPrefs((p) => ({ ...p, ...JSON.parse(saved) }));
    } catch {
      /* Ignore malformed preferences. */
    }
  }, []);
  useEffect(() => {
    if (!chapter || authLoading) return;
    let active = true;
    setRestored(false);
    setRestoreFailed(false);
    const nextIdentity = user?.id ?? "guest";
    setIdentity(nextIdentity);
    interaction.current = false;
    restoringScroll.current = true;
    currentPage(1, false, false);
    const restore = async () => {
      let succeeded = false;
      try {
        let progress: { page: number } | undefined;
        if (user) {
          const library = await request<MangaEntry[]>("/me/mangas");
          progress = library
            .find((entry) => entry.manga.slug === slug)
            ?.progress.find((item) => item.chapterId === chapterId);
        } else {
          const entries = JSON.parse(
            localStorage.getItem(STORAGE) || "[]",
          ) as MangaEntry[];
          progress = entries
            .find((entry) => entry.manga.slug === slug)
            ?.progress.find((item) => item.chapterId === chapterId);
        }
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        if (!active) return;
        if (interaction.current) {
          succeeded = true;
          return;
        }
        const targetPage = progress
          ? Math.max(1, Math.min(chapter.pages.length, progress.page))
          : null;
        if (targetPage) currentPage(targetPage, false, false);
        if (prefsRef.current.mode === "vertical" && progress) {
          const target = pageNodes.current.get(targetPage!);
          if (target) {
            target.loading = "eager";
            await target.decode().catch(() => undefined);
          }
          if (active && !interaction.current && target) {
            const top = target.getBoundingClientRect().top + window.scrollY;
            window.scrollTo({ top, behavior: "instant" });
          } else if (active && !interaction.current)
            window.scrollTo({ top: 0, behavior: "instant" });
        } else if (active && !interaction.current) {
          window.scrollTo({ top: 0, behavior: "instant" });
        }
        succeeded = true;
      } catch {
        if (active) {
          setRestoreFailed(true);
          setSyncError(
            "Não foi possível restaurar seu progresso. Recarregue para tentar novamente.",
          );
        }
      } finally {
        if (active && succeeded) setRestored(true);
        if (active) restoringScroll.current = false;
      }
    };
    void restore();
    return () => {
      active = false;
    };
  }, [
    chapter,
    slug,
    chapterId,
    user,
    authLoading,
    currentPage,
    restoreAttempt,
  ]);

  const persist = useCallback(() => {
    if (
      !restored ||
      restoreFailed ||
      failedPagesRef.current.includes(latest.current.page) ||
      !interaction.current ||
      !chapter ||
      (!manga && !latest.current.userId)
    )
      return;
    const snapshot = { ...latest.current };
    if (snapshot.userId) {
      void request(`/me/mangas/${encodeURIComponent(snapshot.slug)}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId: snapshot.chapterId,
          page: snapshot.page,
        }),
      }).catch((e) => {
        if (e instanceof ApiError && e.statusCode === 401)
          setSyncError(
            "Sua sessão expirou. Entre novamente para sincronizar o progresso.",
          );
        else setSyncError("Não foi possível sincronizar seu progresso.");
      });
    } else {
      if (!manga) return;
      try {
        const entries = JSON.parse(
          localStorage.getItem(STORAGE) || "[]",
        ) as MangaEntry[];
        const existing = entries.find(
          (entry) => entry.manga.slug === snapshot.slug,
        );
        const progress =
          existing?.progress.filter(
            (item) => item.chapterId !== snapshot.chapterId,
          ) ?? [];
        progress.push({
          chapterId: snapshot.chapterId,
          page: snapshot.page,
          completed:
            snapshot.page >= chapter.pages.length ||
            Boolean(
              existing?.progress.find(
                (item) => item.chapterId === snapshot.chapterId,
              )?.completed,
            ),
          updatedAt: new Date().toISOString(),
        });
        const updated: MangaEntry = existing
          ? { ...existing, progress }
          : {
              manga,
              favorite: false,
              following: false,
              progress,
            };
        localStorage.setItem(
          STORAGE,
          JSON.stringify([
            ...entries.filter((entry) => entry.manga.slug !== snapshot.slug),
            updated,
          ]),
        );
      } catch {
        /* Storage can be unavailable in private browsing. */
      }
    }
  }, [restored, restoreFailed, chapter, manga]);
  useEffect(() => {
    persistRef.current = persist;
  }, [persist]);

  useEffect(() => {
    const nextIdentity = user?.id ?? "guest";
    if (identity !== nextIdentity) {
      setIdentity(nextIdentity);
      interaction.current = false;
      setRestored(false);
      currentPage(1, false, false);
    }
    latest.current = { ...latest.current, slug, chapterId, userId: user?.id };
  }, [slug, chapterId, user, identity, currentPage]);
  useEffect(() => {
    if (!restored) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persist, 700);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [page, restored, persist]);
  useEffect(() => {
    mounted.current = true;
    const flush = () => persistRef.current();
    window.addEventListener("pagehide", flush);
    return () => {
      mounted.current = false;
      window.removeEventListener("pagehide", flush);
      if (timer.current) clearTimeout(timer.current);
      flush();
    };
  }, []);

  useEffect(() => {
    if (!chapter || prefs.mode !== "vertical") return;
    observer.current?.disconnect();
    const updateVisiblePage = () => {
      if (programmaticScroll.current) {
        userScrollIntent.current = false;
        return;
      }
      if (restoringScroll.current && !userScrollIntent.current) return;
      const anchor = window.innerHeight * 0.4;
      const candidates: { page: number; distance: number }[] = [];
      pageNodes.current.forEach((node, index) => {
        const rect = node.getBoundingClientRect();
        if (rect.bottom >= 0 && rect.top <= window.innerHeight) {
          const distance = Math.abs(
            Math.min(Math.max(anchor, rect.top), rect.bottom) - anchor,
          );
          candidates.push({ page: index, distance });
        }
      });
      candidates.sort((a, b) => a.distance - b.distance);
      if (candidates[0])
        currentPage(candidates[0].page, false, userScrollIntent.current);
      if (userScrollIntent.current) {
        interaction.current = true;
        restoringScroll.current = false;
        userScrollIntent.current = false;
      }
      if (
        pageNodes.current.size &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2
      ) {
        currentPage(chapter.pages.length, false, false);
      }
    };
    observer.current = new IntersectionObserver(updateVisiblePage, {
      threshold: 0,
    });
    window.addEventListener("scroll", updateVisiblePage, { passive: true });
    const markScrollbarIntent = (event: PointerEvent) => {
      if (event.clientX >= window.innerWidth - 20) {
        userScrollIntent.current = true;
      }
    };
    const markIntent = () => {
      userScrollIntent.current = true;
    };
    window.addEventListener("wheel", markIntent, { passive: true });
    window.addEventListener("touchmove", markIntent, { passive: true });
    window.addEventListener("pointerdown", markScrollbarIntent, {
      passive: true,
    });
    pageNodes.current.forEach((node) => observer.current?.observe(node));
    updateVisiblePage();
    return () => {
      observer.current?.disconnect();
      window.removeEventListener("scroll", updateVisiblePage);
      window.removeEventListener("wheel", markIntent);
      window.removeEventListener("touchmove", markIntent);
      window.removeEventListener("pointerdown", markScrollbarIntent);
    };
  }, [chapter, prefs.mode, currentPage]);
  useEffect(() => {
    if (!chapter) return;
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (connection?.saveData || connection?.effectiveType === "2g") return;
    [page + 1, page + 2].forEach((i) => {
      const p = chapter.pages[i - 1];
      if (p) {
        const img = new Image();
        img.src = mediaUrl(p.url);
      }
    });
  }, [chapter, page]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)
      )
        return;
      if (e.key === "ArrowRight")
        currentPage(page + (prefs.direction === "ltr" ? 1 : -1));
      if (e.key === "ArrowLeft")
        currentPage(page + (prefs.direction === "ltr" ? -1 : 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, prefs.direction, currentPage]);
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const changePrefs = (next: Preferences) => {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS, JSON.stringify(next));
    } catch {}
  };
  const navigateChapter = (offset: number) => {
    const target =
      siblings[siblings.findIndex((c) => c.id === chapterId) + offset];
    if (target) {
      persistRef.current();
      router.push(
        `/mangas/${encodeURIComponent(slug)}/ler/${encodeURIComponent(target.id)}`,
      );
    }
  };
  if (!chapter)
    return (
      <section
        className="manga-reader-status bg-ink-deep px-4 py-12 text-snow"
        role={error ? "alert" : "status"}
      >
        <div className="mx-auto w-full max-w-[1000px] border border-hairline bg-panel p-6 text-center">
          {error ? (
            <>
              <p className="text-body text-snow">{error}</p>
              <button
                className="btn-ghost mt-4 min-h-11"
                onClick={() => {
                  setError("");
                  location.reload();
                }}
              >
                Tentar novamente
              </button>
            </>
          ) : (
            <>
              <p className="text-body text-snow">Carregando capítulo…</p>
              <div
                aria-hidden="true"
                className="skeleton mx-auto mt-6 aspect-[2/3] w-full max-w-[640px]"
              />
            </>
          )}
        </div>
      </section>
    );
  const pageCount = chapter.pages.length;
  const progressPercent = pageCount > 0 ? (page / pageCount) * 100 : 0;
  if (pageCount === 0)
    return (
      <section
        className="bg-ink-deep px-4 py-12 text-snow"
        role="status"
      >
        <div className="mx-auto w-full max-w-[1000px] border border-hairline bg-panel p-6 text-center">
          <p className="text-body text-snow">
            Este capítulo ainda não possui páginas.
          </p>
          {error && (
            <p className="mt-3 text-body-sm text-mist">{error}</p>
          )}
          <a
            className="btn-ghost mt-4 min-h-11"
            href={`/mangas/${encodeURIComponent(slug)}`}
          >
            Voltar para a obra
          </a>
        </div>
      </section>
    );
  const activeChapter = siblings.findIndex((c) => c.id === chapterId);
  return (
    <section
      ref={root}
      className={`manga-reader bg-ink-deep text-snow ${prefs.mode}`}
      aria-label="Leitor de mangá"
    >
      {syncError && (
        <div
          role="alert"
          className="manga-reader-image-error mx-auto mt-3 flex w-full max-w-[1000px] flex-wrap items-center justify-center gap-3 border border-signal/60 bg-panel px-4 py-3 text-center text-body-sm text-snow"
        >
          {syncError}
          <button
            className="btn-ghost min-h-11"
            onClick={() => {
              setSyncError("");
              setRestoreFailed(false);
              setRestored(false);
              interaction.current = false;
              userScrollIntent.current = false;
              setRestoreAttempt((attempt) => attempt + 1);
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {error && (
        <div
          role="status"
          className="mx-auto mt-3 w-full max-w-[1000px] border border-hairline bg-panel px-4 py-3 text-center text-body-sm text-mist"
        >
          {error}
        </div>
      )}
      <header className="manga-reader-toolbar relative z-30 border-b border-hairline bg-panel/95 text-snow md:sticky md:top-0">
        <div className="mx-auto grid w-full max-w-shelf grid-cols-2 items-center gap-2 px-3 py-2 md:flex md:flex-wrap md:justify-center md:gap-3 md:px-4">
          <a
            className="btn-ghost manga-reader-back order-2 min-h-11 w-full px-3 md:order-none md:w-auto"
            href={`/mangas/${encodeURIComponent(slug)}`}
          >
            ← Mangá
          </a>
          <strong className="order-1 col-span-2 min-w-0 truncate text-left text-body-sm font-semibold text-snow md:order-none md:col-span-1 md:text-center">
            Cap. {chapter.number}
            {chapter.title ? ` · ${chapter.title}` : ""}
          </strong>
          <label className="order-4 flex min-h-11 min-w-0 items-center gap-2 text-caption text-mist md:order-none">
            Modo{" "}
            <select
              className="field min-h-11 min-w-0 flex-1 px-2 py-1.5 md:w-auto md:flex-none"
              value={prefs.mode}
              onChange={(e) =>
                changePrefs({
                  ...prefs,
                  mode: e.target.value as Preferences["mode"],
                })
              }
            >
              <option value="vertical">Vertical</option>
              <option value="paged">Paginado</option>
            </select>
          </label>
          <label className="order-5 flex min-h-11 min-w-0 items-center gap-2 text-caption text-mist md:order-none">
            Direção{" "}
            <select
              className="field min-h-11 min-w-0 flex-1 px-2 py-1.5 md:w-auto md:flex-none"
              value={prefs.direction}
              onChange={(e) =>
                changePrefs({
                  ...prefs,
                  direction: e.target.value as Preferences["direction"],
                })
              }
            >
              <option value="ltr">LTR</option>
              <option value="rtl">RTL</option>
            </select>
          </label>
          <label className="order-6 col-span-2 flex min-h-11 min-w-0 items-center gap-2 text-caption text-mist md:order-none md:col-span-1">
            Escala{" "}
            <input
              className="min-h-11 min-w-0 flex-1 md:w-40 md:flex-none"
              aria-label="Escala da página"
              type="range"
              min="60"
              max="120"
              value={prefs.scale}
              onChange={(e) => changePrefs({ ...prefs, scale: +e.target.value })}
            />
          </label>
          <button
            className="btn-ghost manga-reader-fullscreen order-3 min-h-11 w-full px-3 md:order-none md:w-auto"
            onClick={() =>
              !document.fullscreenEnabled
                ? undefined
                : fullscreen
                  ? void document.exitFullscreen()
                  : void root.current?.requestFullscreen()
            }
            disabled={
              typeof document !== "undefined" && !document.fullscreenEnabled
            }
          >
            {fullscreen ? "Sair da tela cheia" : "Tela cheia"}
          </button>
        </div>
        <div
          className="manga-reader-progress absolute inset-x-0 bottom-0 h-1 bg-hairline"
          role="progressbar"
          aria-label="Progresso do capítulo"
          aria-valuemin={1}
          aria-valuemax={chapter.pages.length}
          aria-valuenow={page}
        >
          <span
            className="block h-full bg-ice"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>
      <div
        className="manga-reader-pages mx-auto w-full max-w-[1000px] bg-ink-deep"
        onTouchStart={(e) => {
          touchX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          const delta = e.changedTouches[0].clientX - (touchX.current ?? 0);
          if (prefs.mode === "paged" && Math.abs(delta) > 55)
            currentPage(
              page +
                (delta < 0 ? 1 : -1) * (prefs.direction === "rtl" ? -1 : 1),
            );
        }}
      >
        {(prefs.mode === "vertical"
          ? chapter.pages.map((_, i) => i + 1)
          : [page]
        ).map((i) => {
          const p = chapter.pages[i - 1];
          return (
            <div className="manga-reader-page" key={i}>
              <img
                ref={(node) => {
                  if (node) {
                    pageNodes.current.set(i, node);
                    observer.current?.observe(node);
                  } else pageNodes.current.delete(i);
                }}
                data-page={i}
                src={mediaUrl(p.url)}
                width={p.width}
                height={p.height}
                loading={
                  prefs.mode === "paged" || i === page ? "eager" : "lazy"
                }
                alt={`Página ${i} de ${chapter.pages.length}`}
                style={{
                  width: `min(${p.width}px, ${prefs.scale}%)`,
                  aspectRatio: `${p.width}/${p.height}`,
                }}
                onLoad={() => {
                  setFailedPages((pages) => pages.filter((n) => n !== i));
                  observer.current?.observe(pageNodes.current.get(i)!);
                }}
                onError={() =>
                  setFailedPages((pages) =>
                    pages.includes(i) ? pages : [...pages, i],
                  )
                }
              />
              {failedPages.includes(i) && (
                <div
                  role="alert"
                  className="manga-reader-image-error mt-3 flex flex-wrap items-center justify-center gap-3 border border-signal/60 bg-panel px-4 py-3 text-center text-body-sm text-snow"
                >
                  <span>Falha ao carregar a página {i}.</span>
                  <button
                    className="btn-ghost min-h-11"
                    onClick={() => {
                      const image = pageNodes.current.get(i);
                      if (image)
                        image.src = `${mediaUrl(p.url)}${mediaUrl(p.url).includes("?") ? "&" : "?"}retry=${Date.now()}`;
                    }}
                  >
                    Tentar novamente
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-6">
        <AffiliateSlot placement="MANGA_READER" limit={1} />
      </div>
      <nav
        className="manga-reader-navigation fixed inset-x-0 bottom-0 z-30 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-hairline bg-panel/95 px-2 text-snow md:flex md:flex-wrap md:justify-center md:gap-x-3 md:gap-y-1 md:px-4"
        aria-label="Navegação de leitura"
      >
        <button
          className="btn-ghost manga-reader-nav-page-prev min-h-11 w-full px-2 text-body-sm leading-tight md:order-2 md:ml-4 md:w-auto md:px-4"
          disabled={page <= 1}
          onClick={() => currentPage(page - 1)}
        >
          Página anterior
        </button>
        <span
          className="manga-reader-nav-counter justify-self-center whitespace-nowrap font-mono text-caption text-snow tabular-nums md:order-3"
          aria-live="polite"
        >
          Página {page} de {chapter.pages.length}
        </span>
        <button
          className="btn-ghost manga-reader-nav-page-next min-h-11 w-full px-2 text-body-sm leading-tight md:order-4 md:w-auto md:px-4"
          disabled={page >= chapter.pages.length}
          onClick={() => currentPage(page + 1)}
        >
          Próxima página
        </button>
        <button
          className="btn-ghost manga-reader-nav-chapter-prev min-h-11 w-full px-2 text-body-sm leading-tight md:order-1 md:w-auto md:px-4"
          disabled={activeChapter <= 0}
          onClick={() => navigateChapter(-1)}
        >
          Capítulo anterior
        </button>
        <button
          className="btn-ghost manga-reader-nav-chapter-next min-h-11 w-full px-2 text-body-sm leading-tight md:order-5 md:ml-4 md:w-auto md:px-4"
          disabled={activeChapter < 0 || activeChapter >= siblings.length - 1}
          onClick={() => navigateChapter(1)}
        >
          Próximo capítulo
        </button>
        <p className="manga-reader-hints hidden items-center justify-center gap-2 text-center font-mono text-caption text-mist md:order-last md:mt-1 md:flex md:basis-full">
          {prefs.direction === "ltr" ? (
            <>
              <kbd className="border border-hairline bg-panel-subtle px-1.5 py-0.5 font-mono text-caption text-snow">
                ←
              </kbd>{" "}
              Página anterior ·{" "}
              <kbd className="border border-hairline bg-panel-subtle px-1.5 py-0.5 font-mono text-caption text-snow">
                →
              </kbd>{" "}
              Próxima página
            </>
          ) : (
            <>
              <kbd className="border border-hairline bg-panel-subtle px-1.5 py-0.5 font-mono text-caption text-snow">
                →
              </kbd>{" "}
              Página anterior ·{" "}
              <kbd className="border border-hairline bg-panel-subtle px-1.5 py-0.5 font-mono text-caption text-snow">
                ←
              </kbd>{" "}
              Próxima página
            </>
          )}
        </p>
      </nav>
    </section>
  );
}
