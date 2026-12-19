"use client";
import Link from "@/runtime/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { MangaEntry } from "./types";
import {
  isMangaEntry,
  latestMangaProgress,
  readGuestMangaEntries,
} from "./helpers";
import { MangaCard } from "./MangaCard";
import { MangaReadingProgress } from "./MangaReadingProgress";
import { MangaLibrarySkeleton } from "./MangaSkeletons";
import { SectionLabel } from "@/components/common/SectionLabel";
import { EmptyState } from "@/components/ui/EmptyState";

type LibraryTab =
  | "todos"
  | "favoritos"
  | "acompanhando"
  | "em-andamento"
  | "concluidos"
  | "lidos-recentes";

const TABS: { id: LibraryTab; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "favoritos", label: "Favoritos" },
  { id: "acompanhando", label: "Acompanhando" },
  { id: "em-andamento", label: "Em andamento" },
  { id: "concluidos", label: "Concluídos" },
  { id: "lidos-recentes", label: "Lidos recentes" },
];

/**
 * Abas derivadas só dos campos que já existem em MangaEntry — nenhum campo
 * de status novo: favorito/following são flags da entrada; "em andamento" e
 * "concluídos" saem do progresso (algum/nemhum capítulo não concluído);
 * "lidos recentes" ordena pelo `updatedAt` do progresso mais recente.
 */
function filterEntries(entries: MangaEntry[], tab: LibraryTab): MangaEntry[] {
  switch (tab) {
    case "favoritos":
      return entries.filter((e) => e.favorite);
    case "acompanhando":
      return entries.filter((e) => e.following);
    case "em-andamento":
      return entries.filter(
        (e) => e.progress.length > 0 && e.progress.some((p) => !p.completed),
      );
    case "concluidos":
      return entries.filter(
        (e) => e.progress.length > 0 && e.progress.every((p) => p.completed),
      );
    case "lidos-recentes":
      return entries
        .filter((e) => e.progress.length > 0)
        .sort(
          (a, b) =>
            Date.parse(latestMangaProgress(b)?.updatedAt ?? "") -
            Date.parse(latestMangaProgress(a)?.updatedAt ?? ""),
        );
    default:
      return entries;
  }
}

export default function MangaLibrary() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [entries, setEntries] = useState<MangaEntry[]>([]);
  const [error, setError] = useState("");
  const [fetching, setFetching] = useState(true);
  const [retryNonce, setRetryNonce] = useState(0);
  const [tab, setTab] = useState<LibraryTab>("todos");
  const tabRefs = useRef<Partial<Record<LibraryTab, HTMLButtonElement | null>>>(
    {},
  );

  // Mantém a aba ativa visível na linha rolável do mobile (`inline: nearest`
  // só rola o container); movimento reduzido desliga o deslize suave.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tabRefs.current[tab]?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [tab]);

  useEffect(() => {
    let active = true;
    // Descarta as entradas do usuário anterior já na troca de conta: enquanto
    // auth/fetch resolvem, só o skeleton aparece (nada de flash de vazio).
    setEntries([]);
    setError("");
    setFetching(true);
    if (loading)
      return () => {
        active = false;
      };
    if (userId)
      request<MangaEntry[]>("/me/mangas")
        .then((data) => active && setEntries(data.filter(isMangaEntry)))
        .catch(
          () => active && setError("Não foi possível carregar sua biblioteca."),
        )
        .finally(() => {
          if (active) setFetching(false);
        });
    else {
      setEntries(readGuestMangaEntries());
      setFetching(false);
    }
    return () => {
      active = false;
    };
  }, [userId, loading, retryNonce]);

  const isLoading = loading || fetching;
  const visible = useMemo(() => filterEntries(entries, tab), [entries, tab]);
  const counts = useMemo(() => {
    const byTab = {} as Record<LibraryTab, number>;
    for (const { id } of TABS) byTab[id] = filterEntries(entries, id).length;
    return byTab;
  }, [entries]);

  return (
    <section className="mx-auto max-w-shelf px-4 py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionLabel level={1}>Biblioteca de mangás</SectionLabel>
          <p className="mt-2 text-body-sm text-mist">
            {user
              ? "Sincronizada com sua conta."
              : "Biblioteca salva somente neste navegador e separada da sua conta."}
          </p>
        </div>
        <Link href="/mangas" className="btn-ghost min-h-11">
          Explorar mangás
        </Link>
      </div>
      {isLoading ? (
        <MangaLibrarySkeleton />
      ) : error ? (
        <div>
          <p role="alert" className="text-red-300">
            {error}
          </p>
          <button
            type="button"
            className="btn-ghost min-h-11 mt-3"
            onClick={() => setRetryNonce((n) => n + 1)}
          >
            Tentar novamente
          </button>
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          text="Sua biblioteca ainda está vazia."
          action={
            <Link href="/mangas" className="btn-ghost min-h-11">
              Explorar mangás
            </Link>
          }
        />
      ) : (
        <>
          <div
            className="mb-6 flex overflow-x-auto whitespace-nowrap border-b border-hairline md:flex-wrap md:overflow-x-visible"
            role="group"
            aria-label="Filtrar biblioteca"
          >
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`min-h-11 shrink-0 border-b-2 px-3 py-2 font-display text-body-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${
                  tab === id
                    ? "border-ice text-ice"
                    : "border-transparent text-mist hover:text-ice"
                }`}
              >
                {label}{" "}
                <span className="font-mono text-caption tabular-nums">
                  {counts[id]}
                </span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <EmptyState
              variant="compact"
              text="Nenhum mangá nesta aba."
              action={
                <button
                  type="button"
                  className="btn-ghost min-h-11"
                  onClick={() => setTab("todos")}
                >
                  Ver todos
                </button>
              }
            />
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {visible.map((e) => {
                const last = latestMangaProgress(e);
                const inProgress = e.progress.filter((p) => !p.completed).length;
                const badges = [
                  e.favorite ? "Favorito" : null,
                  e.following ? "Acompanhando" : null,
                  inProgress > 0 ? `${inProgress} em andamento` : null,
                ].filter(Boolean);
                return (
                  <li key={e.manga.slug}>
                    <MangaCard manga={e.manga} spotlight={false} />
                    {badges.length > 0 && (
                      <div className="mt-2 text-body-sm text-mist">
                        {badges.join(" · ")}
                      </div>
                    )}
                    {last && (
                      <MangaReadingProgress
                        page={last.page}
                        pageCount={last.chapter?.pageCount}
                        title={e.manga.title}
                        className="mt-2"
                      />
                    )}
                    {last && (
                      <Link
                        className="mt-1 inline-flex min-h-11 items-center text-body-sm text-ice underline"
                        href={`/mangas/${encodeURIComponent(e.manga.slug)}/ler/${encodeURIComponent(last.chapterId)}`}
                      >
                        {last.completed
                          ? "Reler último capítulo"
                          : "Continuar lendo"}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
