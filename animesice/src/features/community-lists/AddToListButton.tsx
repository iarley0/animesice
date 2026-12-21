"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { CommunityListSummary } from "@/types";
import Link from "@/runtime/link";

function ListIcon({ added }: { added: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 5h16M3 11h8M3 17h6" />
      <path d={added ? "m13 16 3 3 6-7" : "M17 12v8m-4-4h8"} />
    </svg>
  );
}

export function AddToListButton({
  animeId,
  compact = false,
  animeTitle,
  className = "",
}: {
  animeId: string;
  compact?: boolean;
  animeTitle?: string;
  className?: string;
}) {
  const { user, loading: checkingUser } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<CommunityListSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const busy = pending !== null;
  const hasAnime = (list: CommunityListSummary) =>
    list.items.some((item) => item.anime.id === animeId);
  const added = !!user && lists.some(hasAnime);
  const label = added ? "Nas listas" : "Adicionar à lista";

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  async function show() {
    setOpen(true);
    if (!user || loading || busy) return;
    setLoading(true);
    setMsg("");
    setError("");
    try {
      const res = await api.getMyCommunityLists(1, 50);
      // A prévia só inclui quatro títulos. Preserve a resposta completa enquanto a lista não mudar.
      setLists((prev) =>
        res.data.map(
          (list) =>
            prev.find(
              (item) =>
                item.id === list.id &&
                item.updatedAt === list.updatedAt &&
                hasAnime(item),
            ) ?? list,
        ),
      );
    } catch {
      setLists([]);
      setError("Não foi possível carregar suas listas. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function add(list?: CommunityListSummary) {
    if (busy || loading || (!list && title.trim().length < 3)) return;
    setPending(list?.id ?? "create");
    setMsg("");
    setError("");
    let target = list;
    try {
      if (!target) {
        const created = await api.createCommunityList({
          title: title.trim(),
          isPublic: true,
        });
        target = created;
        setLists((prev) => [created, ...prev]);
        setTitle("");
        setPending(created.id);
      }
      const updated = await api.addCommunityListItem(target.slug, { animeId });
      setLists((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setMsg(
        list ? "Adicionado à lista." : "Lista criada e título adicionado.",
      );
    } catch (err) {
      const reason = err instanceof ApiError ? err.message : "Tente novamente.";
      setError(
        !list && target
          ? `Lista criada, mas o anime não foi adicionado. ${reason}`
          : reason,
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={compact && animeTitle ? `${label} · ${animeTitle}` : label}
        disabled={checkingUser}
        aria-busy={checkingUser}
        aria-haspopup="dialog"
        title={label}
        data-selected={added}
        className={`btn-ghost ${compact ? "w-full gap-1 px-1 text-label focus-visible:-outline-offset-2" : ""} ${className}`}
        onClick={show}
      >
        <ListIcon added={added} />
        {compact ? "Listas" : label}
      </button>
      {open && (
        <dialog
          aria-label="Adicionar à lista"
          ref={dialog}
          onClose={() => setOpen(false)}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-2rem))] overscroll-contain rounded-md border border-hairline bg-panel p-4 text-left text-snow shadow-2xl backdrop:bg-black/75 sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-xl">Suas listas</h2>
            <button
              type="button"
              className="btn-icon"
              aria-label="Fechar"
              onClick={() => dialog.current?.close()}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 18 18"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m4 4 10 10M14 4 4 14" />
              </svg>
            </button>
          </div>
          {!user ? (
            <Link href="/entrar" className="btn-ice w-full">
              Entre para usar Listas
            </Link>
          ) : loading ? (
            <p role="status" className="text-body-sm text-mist">
              Carregando listas…
            </p>
          ) : (
            <>
              <div
                className="-mx-1 max-h-60 space-y-2 overflow-y-auto overscroll-contain p-1"
                data-lenis-prevent
              >
                {!lists.length && !error && (
                  <p className="text-body-sm text-mist">
                    Você ainda não tem listas.
                  </p>
                )}
                {lists.map((list) => {
                  const selected = hasAnime(list);
                  const saving = pending === list.id;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      disabled={busy || selected}
                      aria-busy={saving}
                      data-selected={selected}
                      onClick={() => add(list)}
                      className="btn-ghost w-full justify-start px-3 py-2 text-left"
                    >
                      <ListIcon added={selected} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate" title={list.title}>
                          {list.title}
                        </span>
                        <span className="block text-caption text-mist">
                          {list._count.items}{" "}
                          {list._count.items === 1 ? "título" : "títulos"}
                        </span>
                      </span>
                      <span className="text-label text-ice">
                        {saving
                          ? "Adicionando…"
                          : selected
                            ? "Adicionado"
                            : "Adicionar"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void add();
                }}
                className="mt-4 border-t border-hairline pt-4"
              >
                <label className="block text-body-sm font-medium">
                  Criar lista pública
                  <input
                    className="field mt-2"
                    value={title}
                    disabled={busy}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Nome da lista"
                    minLength={3}
                    maxLength={80}
                  />
                </label>
                <button
                  className="btn-ice mt-2 w-full"
                  disabled={busy || title.trim().length < 3}
                  aria-busy={pending === "create"}
                  type="submit"
                >
                  {pending === "create" ? "Criando…" : "Criar"}
                </button>
              </form>
              <p
                role="status"
                className="text-body-sm text-ice empty:hidden mt-3"
              >
                {msg}
              </p>
              {error && (
                <p role="alert" className="mt-3 text-body-sm text-signal">
                  {error}
                </p>
              )}
            </>
          )}
        </dialog>
      )}
    </>
  );
}
