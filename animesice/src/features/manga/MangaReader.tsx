"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { API_URL, ApiError, request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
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
        className="manga-reader-status"
        role={error ? "alert" : "status"}
      >
        {error ? (
          <>
            <p>{error}</p>
            <button
              onClick={() => {
                setError("");
                location.reload();
              }}
            >
              Tentar novamente
            </button>
          </>
        ) : (
          "Carregando capítulo…"
        )}
      </section>
    );
  const activeChapter = siblings.findIndex((c) => c.id === chapterId);
  return (
    <section
      ref={root}
      className={`manga-reader ${prefs.mode}`}
      aria-label="Leitor de mangá"
    >
      {syncError && (
        <div role="alert" className="manga-reader-image-error">
          {syncError}
          <button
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
        <div role="status" className="manga-reader-image-error">
          {error}
        </div>
      )}
      <header className="manga-reader-toolbar">
        <a href={`/mangas/${encodeURIComponent(slug)}`}>← Mangá</a>
        <strong>
          Cap. {chapter.number}
          {chapter.title ? ` · ${chapter.title}` : ""}
        </strong>
        <label>
          Modo{" "}
          <select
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
        <label>
          Direção{" "}
          <select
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
        <label>
          Escala{" "}
          <input
            aria-label="Escala da página"
            type="range"
            min="60"
            max="120"
            value={prefs.scale}
            onChange={(e) => changePrefs({ ...prefs, scale: +e.target.value })}
          />
        </label>
        <button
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
      </header>
      <div
        className="manga-reader-progress"
        role="progressbar"
        aria-label="Progresso do capítulo"
        aria-valuemin={1}
        aria-valuemax={chapter.pages.length}
        aria-valuenow={page}
      >
        <span style={{ width: `${(page / chapter.pages.length) * 100}%` }} />
      </div>
      <div
        className="manga-reader-pages"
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
                <div role="alert" className="manga-reader-image-error">
                  <span>Falha ao carregar a página {i}.</span>
                  <button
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
      <nav
        className="manga-reader-navigation"
        aria-label="Navegação de leitura"
      >
        <button disabled={page <= 1} onClick={() => currentPage(page - 1)}>
          Página anterior
        </button>
        <span aria-live="polite">
          Página {page} de {chapter.pages.length}
        </span>
        <button
          disabled={page >= chapter.pages.length}
          onClick={() => currentPage(page + 1)}
        >
          Próxima página
        </button>
        <button
          disabled={activeChapter <= 0}
          onClick={() => navigateChapter(-1)}
        >
          Capítulo anterior
        </button>
        <button
          disabled={activeChapter < 0 || activeChapter >= siblings.length - 1}
          onClick={() => navigateChapter(1)}
        >
          Próximo capítulo
        </button>
      </nav>
    </section>
  );
}
