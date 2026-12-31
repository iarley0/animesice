"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import Image from "@/runtime/image";
import Link from "@/runtime/link";
import { usePathname, useRouter } from "@/runtime/navigation";
import { SearchField } from "@/components/ui/SearchField";
import { animeStatusLabel } from "@/lib/anime-labels";
import { api } from "@/lib/api";
import { safeImageSrc } from "@/lib/url";
import {
  MAX_AUTOCOMPLETE_RESULTS,
  addRecentSearch,
  clearRecentSearches,
  normalizeAutocompleteItems,
  readRecentSearches,
  removeRecentSearch,
  type AutocompleteAnimeItem,
} from "@/lib/search-history";

const DEBOUNCE_MS = 200;
const NETWORK_ERROR_MESSAGE = "Não foi possível buscar agora. Tente novamente.";

export interface HeaderSearchProps {
  id: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  showShortcutHint?: boolean;
  onNavigate?: () => void;
}

type ActiveOption =
  | { kind: "anime"; href: string; term: string }
  | { kind: "all"; href: string; term: string }
  | { kind: "recent"; href: string; term: string };

function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError";
  }
  return error instanceof Error && error.name === "AbortError";
}

function audioLabel(audio: AutocompleteAnimeItem["audio"]): string | null {
  if (audio === "DUBLADO") return "Dublado";
  if (audio === "LEGENDADO") return "Legendado";
  return null;
}

function buildMetaLine(anime: AutocompleteAnimeItem): string {
  const parts: string[] = [];
  if (anime.year) parts.push(String(anime.year));
  const audio = audioLabel(anime.audio);
  if (audio) parts.push(audio);
  if (anime.status) parts.push(animeStatusLabel(anime.status));
  return parts.join(" · ");
}

export function HeaderSearch({
  id,
  inputRef,
  autoFocus = false,
  placeholder = "Buscar título...",
  className = "",
  showShortcutHint = false,
  onNavigate,
}: HeaderSearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const internalInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<AutocompleteAnimeItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmed = query.trim();
  const listboxId = `${id}-listbox`;
  const hasQuery = trimmed.length > 0;
  const showDropdown = isOpen && (hasQuery || recentSearches.length > 0);

  const visibleResults = !loading && !error ? results : [];

  const options: ActiveOption[] = hasQuery
    ? [
        ...visibleResults.map((anime) => ({
          kind: "anime" as const,
          href: `/animes/${encodeURIComponent(anime.slug)}`,
          term: trimmed,
        })),
        {
          kind: "all" as const,
          href: `/buscar?q=${encodeURIComponent(trimmed)}`,
          term: trimmed,
        },
      ]
    : recentSearches.map((term) => ({
        kind: "recent" as const,
        href: `/buscar?q=${encodeURIComponent(term)}`,
        term,
      }));

  const activeOptionId =
    showDropdown && activeIndex >= 0 && activeIndex < options.length
      ? `${id}-option-${activeIndex}`
      : undefined;

  const liveMessage = !isOpen || !hasQuery
    ? ""
    : loading
      ? "Buscando..."
      : error
        ? error
        : hasSearched && results.length === 0
          ? "Nenhum título encontrado."
          : hasSearched
            ? `${results.length} ${results.length === 1 ? "resultado encontrado" : "resultados encontrados"}.`
            : "";

  function cancelPendingRequest() {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }

  function setMergedInputRef(node: HTMLInputElement | null) {
    internalInputRef.current = node;
    if (inputRef) {
      inputRef.current = node;
    }
  }

  // Fecha o dropdown ao navegar para outra rota.
  useEffect(() => {
    cancelPendingRequest();
    setIsOpen(false);
    setActiveIndex(-1);
  }, [pathname]);

  // Cancela qualquer requisição pendente ao desmontar.
  useEffect(() => {
    return () => {
      cancelPendingRequest();
    };
  }, []);

  // Fecha ao clicar fora do componente.
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setActiveIndex(-1);
        cancelPendingRequest();
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  // Busca com debounce de 200ms e cancelamento via AbortController.
  useEffect(() => {
    cancelPendingRequest();

    if (!isOpen || !trimmed) {
      setLoading(false);
      setError(null);
      if (!trimmed) {
        setResults([]);
        setHasSearched(false);
      }
      setActiveIndex(-1);
      return;
    }

    setLoading(true);
    setError(null);
    setActiveIndex(-1);

    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      const controller = new AbortController();
      abortRef.current = controller;

      api
        .listAnimes(1, MAX_AUTOCOMPLETE_RESULTS, trimmed, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          setResults(
            normalizeAutocompleteItems(res.data, MAX_AUTOCOMPLETE_RESULTS),
          );
          setError(null);
          setHasSearched(true);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return;
          setResults([]);
          setError(NETWORK_ERROR_MESSAGE);
          setHasSearched(true);
          setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelPendingRequest();
    };
  }, [isOpen, trimmed]);

  // Mantém a opção ativa visível durante navegação por teclado.
  useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({
      block: "nearest",
    });
  }, [activeOptionId]);

  function refreshHistory() {
    setRecentSearches(readRecentSearches());
  }

  function closeDropdown() {
    cancelPendingRequest();
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function commitNavigation(href: string, termToSave: string) {
    if (termToSave) {
      setRecentSearches(addRecentSearch(termToSave));
    }
    closeDropdown();
    onNavigate?.();
    router.push(href);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed) return;
    commitNavigation(`/buscar?q=${encodeURIComponent(trimmed)}`, trimmed);
  }

  function handleInputKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (!isOpen) {
        refreshHistory();
        setIsOpen(true);
        if (hasQuery || readRecentSearches().length > 0) {
          e.preventDefault();
          setActiveIndex(0);
        }
        return;
      }
      if (options.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      if (!isOpen) {
        refreshHistory();
        setIsOpen(true);
        const nextLen = hasQuery ? options.length : readRecentSearches().length;
        if (nextLen > 0) {
          e.preventDefault();
          setActiveIndex(nextLen - 1);
        }
        return;
      }
      if (options.length > 0) {
        e.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === "Enter" && showDropdown && activeIndex >= 0) {
      const selected = options[activeIndex];
      if (selected) {
        e.preventDefault();
        commitNavigation(selected.href, selected.term);
      }
      return;
    }

    if (e.key === "Escape" && showDropdown) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation?.();
      closeDropdown();
    }
  }

  function handleRemoveRecent(term: string) {
    const next = removeRecentSearch(term);
    setRecentSearches(next);
    setActiveIndex(-1);
    internalInputRef.current?.focus();
  }

  function handleClearRecent() {
    clearRecentSearches();
    setRecentSearches([]);
    setActiveIndex(-1);
    internalInputRef.current?.focus();
  }

  const showHint = showShortcutHint && !query && !isOpen;

  return (
    <div
      ref={containerRef}
      className={`relative ${className}`.trim()}
      onBlur={(e) => {
        const nextTarget = e.relatedTarget as Node | null;
        if (!nextTarget || containerRef.current?.contains(nextTarget)) return;
        closeDropdown();
      }}
    >
      <form onSubmit={handleSubmit} role="search" className="relative">
        <label htmlFor={id} className="sr-only">
          Buscar animes
        </label>
        <SearchField
          id={id}
          ref={setMergedInputRef}
          value={query}
          autoFocus={autoFocus}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-label="Buscar animes"
          placeholder={placeholder}
          className={showHint ? "lg:pr-24" : ""}
          onFocus={() => {
            refreshHistory();
            setIsOpen(true);
          }}
          onChange={(e) => {
            const nextValue = e.target.value;
            setQuery(nextValue);
            setIsOpen(true);
            setActiveIndex(-1);
            if (!nextValue.trim()) {
              refreshHistory();
            }
          }}
          onKeyDown={handleInputKeyDown}
        />
        {showHint && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-1 font-mono text-[11px] text-mist-soft lg:inline-flex"
          >
            <kbd className="border border-hairline bg-ink/80 px-1.5 py-0.5 text-mist">
              Ctrl K
            </kbd>
            <span className="text-mist-soft/70">/</span>
            <kbd className="border border-hairline bg-ink/80 px-1.5 py-0.5 text-mist">
              /
            </kbd>
          </span>
        )}
      </form>

      <p role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={hasQuery ? "Sugestões de animes" : "Buscas recentes"}
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[min(70vh,28rem)] overflow-y-auto border border-hairline bg-ink shadow-lg shadow-black/50"
        >
          {hasQuery ? (
            <>
              {loading && (
                <div className="px-3 py-3 text-body-sm text-mist-soft">
                  Buscando...
                </div>
              )}

              {!loading && error && (
                <div className="px-3 py-3 text-body-sm text-signal">
                  {error}
                </div>
              )}

              {!loading && !error && hasSearched && results.length === 0 && (
                <div className="px-3 py-3 text-body-sm text-mist-soft">
                  Nenhum título encontrado.
                </div>
              )}

              {visibleResults.length > 0 && (
                <div role="presentation" className="divide-y divide-hairline/70">
                  {visibleResults.map((anime, index) => {
                    const isActive = activeIndex === index;
                    const coverSrc = safeImageSrc(anime.coverImage, anime.slug);
                    const meta = buildMetaLine(anime);
                    const href = `/animes/${encodeURIComponent(anime.slug)}`;

                    return (
                      <Link
                        key={anime.id}
                        id={`${id}-option-${index}`}
                        role="option"
                        aria-selected={isActive}
                        tabIndex={-1}
                        href={href}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => {
                          setRecentSearches(addRecentSearch(trimmed));
                          closeDropdown();
                          onNavigate?.();
                        }}
                        className={`flex min-h-11 items-center gap-3 px-3 py-2 transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ice ${
                          isActive
                            ? "bg-ice/15 text-snow"
                            : "text-mist hover:bg-hairline/50 hover:text-snow"
                        }`}
                      >
                        <span className="h-12 w-8 shrink-0 overflow-hidden bg-hairline/40">
                          {coverSrc ? (
                            <Image
                              src={coverSrc}
                              alt=""
                              width={32}
                              height={48}
                              className="h-12 w-8 object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-full w-full items-center justify-center text-caption font-semibold text-mist-soft"
                            >
                              {anime.title.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body-sm font-medium text-snow">
                            {anime.title}
                          </span>
                          {meta && (
                            <span className="block truncate text-caption text-mist-soft">
                              {meta}
                            </span>
                          )}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}

              <Link
                id={`${id}-option-${visibleResults.length}`}
                role="option"
                aria-selected={activeIndex === visibleResults.length}
                tabIndex={-1}
                href={`/buscar?q=${encodeURIComponent(trimmed)}`}
                onMouseEnter={() => setActiveIndex(visibleResults.length)}
                onClick={() => {
                  setRecentSearches(addRecentSearch(trimmed));
                  closeDropdown();
                  onNavigate?.();
                }}
                className={`flex min-h-11 items-center justify-between gap-2 border-t border-hairline px-3 py-2 text-body-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ice ${
                  activeIndex === visibleResults.length
                    ? "bg-ice/15 text-ice"
                    : "text-ice hover:bg-hairline/50"
                }`}
              >
                <span className="truncate">
                  Ver todos os resultados para “{trimmed}”
                </span>
                <span aria-hidden="true" className="shrink-0">
                  →
                </span>
              </Link>
            </>
          ) : (
            <div role="presentation">
              <div className="flex items-center justify-between border-b border-hairline px-3 py-1.5">
                <span className="font-display text-caption font-semibold uppercase tracking-wide text-mist-soft">
                  Buscas recentes
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleClearRecent}
                  className="inline-flex min-h-11 items-center px-2 text-caption font-medium text-mist-soft transition-colors hover:text-snow focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ice motion-reduce:transition-none"
                >
                  Limpar
                </button>
              </div>
              <div role="presentation" className="divide-y divide-hairline/60">
                {recentSearches.map((term, index) => {
                  const isActive = activeIndex === index;
                  const href = `/buscar?q=${encodeURIComponent(term)}`;
                  return (
                    <div
                      key={term.toLowerCase()}
                      role="presentation"
                      className={`flex items-center ${
                        isActive ? "bg-ice/15" : "hover:bg-hairline/40"
                      }`}
                    >
                      <Link
                        id={`${id}-option-${index}`}
                        role="option"
                        aria-selected={isActive}
                        tabIndex={-1}
                        href={href}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => {
                          setRecentSearches(addRecentSearch(term));
                          closeDropdown();
                          onNavigate?.();
                        }}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-body-sm text-mist transition-colors hover:text-snow focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ice motion-reduce:transition-none"
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                          className="shrink-0 text-mist-soft"
                        >
                          <circle
                            cx="8"
                            cy="8"
                            r="6"
                            stroke="currentColor"
                            strokeWidth="1.4"
                          />
                          <path
                            d="M8 5v3.25l2.25 1.25"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span className="truncate">{term}</span>
                      </Link>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleRemoveRecent(term)}
                        aria-label={`Remover ${term} do histórico`}
                        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-mist-soft transition-colors hover:text-snow focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ice motion-reduce:transition-none"
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M4 4l8 8M12 4l-8 8"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
