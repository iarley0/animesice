"use client";

import { useRef, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { CommunityListSummary } from "@/types";
import Link from "@/runtime/link";

export function AddToListButton({
  animeId,
  compact,
  className = "",
}: {
  animeId: string;
  compact?: boolean;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<CommunityListSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    if (!user) return;
    setLoading(true);
    api
      .getMyCommunityLists(1, 50)
      .then((res) => setLists(res.data ?? []))
      .catch(() => setLists([]))
      .finally(() => setLoading(false));
  }, [open, user]);

  async function add(slug: string) {
    setMsg("");
    try {
      await api.addCommunityListItem(slug, { animeId });
      setMsg("Adicionado à lista.");
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Erro ao adicionar.");
    }
  }

  async function createAndAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setMsg("");
    try {
      const list = await api.createCommunityList({
        title: title.trim(),
        isPublic: true,
      });
      await api.addCommunityListItem(list.slug, { animeId });
      setLists((prev) => [list, ...prev]);
      setTitle("");
      setMsg("Lista criada e título adicionado.");
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Erro ao criar lista.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        aria-label="Adicionar à lista"
        className={
          compact
            ? "size-11 rounded-full bg-black/80 text-xl text-ice"
            : "btn-ghost"
        }
        onClick={() => setOpen(true)}
      >
        {compact ? "+" : "Adicionar à lista"}
      </button>
      {open && (
        <dialog
          aria-label="Adicionar à lista"
          ref={dialog}
          onClose={() => setOpen(false)}
          className="m-auto w-80 border border-hairline bg-panel p-3 text-snow shadow-lg backdrop:bg-black/70"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="font-mono text-caption uppercase tracking-wider text-mist">
              Suas listas
            </p>
            <button
              className="text-mist hover:text-snow"
              onClick={() => setOpen(false)}
            >
              Fechar
            </button>
          </div>
          {!user ? (
            <p className="text-body-sm text-mist">
              <Link href="/login" className="text-ice underline">
                Entre
              </Link>{" "}
              para usar listas.
            </p>
          ) : loading ? (
            <p className="text-body-sm text-mist">Carregando...</p>
          ) : (
            <div className="max-h-48 space-y-1 overflow-auto">
              {lists.length === 0 ? (
                <p className="text-body-sm text-mist">
                  Você ainda não tem listas.
                </p>
              ) : (
                lists.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => add(l.slug)}
                    className="flex w-full items-center justify-between border border-hairline px-2 py-2 text-left text-body-sm text-snow hover:border-ice/40"
                  >
                    <span className="truncate">{l.title}</span>
                    <span className="ml-2 text-caption text-mist">
                      {l._count.items}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
          {user && (
            <form
              onSubmit={createAndAdd}
              className="mt-3 border-t border-hairline pt-3"
            >
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-mist">
                Criar lista pública
              </label>
              <div className="flex gap-2">
                <input
                  className="field min-w-0 flex-1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Nome da lista"
                  maxLength={80}
                />
                <button className="btn-ghost" disabled={creating} type="submit">
                  {creating ? "..." : "Criar"}
                </button>
              </div>
            </form>
          )}
          {msg && (
            <p role="status" className="mt-2 text-body-sm text-mist">
              {msg}
            </p>
          )}
        </dialog>
      )}
    </div>
  );
}
