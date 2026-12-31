"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Modal as SharedModal } from "@/components/common/Modal";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import type { WatchStatus } from "@/types";

const STATUS_LABELS: Record<WatchStatus, string> = {
  PLANNING: "Planejo ver",
  WATCHING: "Assistindo",
  COMPLETED: "Concluído",
  ON_HOLD: "Em pausa",
  DROPPED: "Dropado",
};

type ListEntry = Parameters<typeof api.upsertAnimeList>[1] & { status: WatchStatus };

interface AnimeListButtonProps {
  slug: string;
  className?: string;
}

/**
 * Botão "Adicionar à lista pessoal" — abre modal para escolher status,
 * nota, número de episódios assistidos, notas privadas e privacidade.
 * Lê o estado atual via `checkAnimeList` ao montar.
 */
export function AnimeListButton({ slug, className }: AnimeListButtonProps) {
  const { user } = useAuth();
  const [checking, setChecking] = useState(true);
  const [existing, setExisting] = useState<ListEntry | null>(null);
  const inList = existing !== null;
  const [draft, setDraft] = useState<ListEntry | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(null);
    if (!user?.id) return;
    let cancelled = false;
    setChecking(true);
    api.checkAnimeList(slug)
      .then((res) => {
        if (!cancelled) setExisting(res.inList ? { status: (res.status ?? "PLANNING") as WatchStatus } : null);
      })
      .catch(() => { if (!cancelled) setExisting(null); })
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; };
  }, [user?.id, slug]);

  function openModal() {
    setError(null);
    setConfirming(false);
    setDraft(existing ?? { status: "PLANNING" });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setError(null);
    try {
      // A consulta inicial só informa o status. Não sobrescreva os campos ausentes com valores padrão.
      await api.upsertAnimeList(slug, draft);
      setExisting(draft);
      setDraft(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.removeAnimeList(slug);
      setExisting(null);
      setDraft(null);
    } catch (e) {
      setConfirming(false);
      setError(e instanceof ApiError ? e.message : "Erro ao remover.");
    } finally {
      setSaving(false);
    }
  }

  if (!user) {
    return (
      <Link href="/entrar" className={className ?? "btn-ghost px-2"}>
        Lista pessoal
      </Link>
    );
  }

  if (checking) {
    return (
      <button type="button" disabled aria-busy="true" className={className ?? "btn-ghost px-2"}>
        Lista...
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        data-selected={inList}
        onClick={openModal}
        className={`btn-ghost px-2 sm:px-4 ${className ?? ""}`}
        title={inList ? "Editar lista pessoal" : "Adicionar à lista pessoal"}
      >
        {inList ? `✓ ${STATUS_LABELS[existing.status]}` : "Lista pessoal"}
      </button>

      {draft && confirming && (
        <ConfirmDialog
          open
          title="Remover da lista pessoal?"
          confirmLabel="Confirmar remoção"
          busyLabel="Removendo…"
          busy={saving}
          onCancel={() => { if (!saving) setConfirming(false); }}
          onConfirm={handleRemove}
        >
          O progresso e as notas deste anime na lista pessoal serão removidos.
        </ConfirmDialog>
      )}

      {draft && !confirming && (
        <SharedModal open canClose={!saving} hideDefaultFooter onClose={() => setDraft(null)} title={inList ? "Editar lista pessoal" : "Adicionar à lista pessoal"}>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="anime-list-status" className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist">
                Status
              </label>
              <select
                id="anime-list-status"
                value={draft.status}
                onChange={(e) => {
                  setDraft({ ...draft, status: e.target.value as WatchStatus });
                }}
                disabled={saving} className="field"
              >
                {(Object.keys(STATUS_LABELS) as WatchStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="anime-list-score" className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist">
                  Nota (0-10)
                </label>
                <input
                  id="anime-list-score"
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  defaultValue={draft.score}
                  onChange={(e) => setDraft({ ...draft, score: e.target.value === "" ? undefined : e.target.valueAsNumber })}
                  placeholder="—"
                  disabled={saving} className="field"
                />
              </div>
              <div>
                <label htmlFor="anime-list-episodes" className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist">
                  Episódios assistidos
                </label>
                <input
                  id="anime-list-episodes"
                  type="number"
                  min="0"
                  defaultValue={draft.episodesWatched}
                  onChange={(e) => setDraft({ ...draft, episodesWatched: Number(e.target.value) })}
                  placeholder="0"
                  disabled={saving} className="field"
                />
              </div>
            </div>

            <div>
              <label htmlFor="anime-list-notes" className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist">
                Notas (privadas)
              </label>
              <textarea
                id="anime-list-notes"
                value={draft.notes ?? ""}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                rows={3}
                placeholder="Sua nota pessoal..."
                disabled={saving} className="field"
              />
            </div>

            <label className="flex min-h-11 items-center gap-2 cursor-pointer">
              <input
                type="checkbox" disabled={saving}
                checked={draft.private ?? false}
                onChange={(e) => setDraft({ ...draft, private: e.target.checked })}
                className="h-4 w-4 accent-ice"
              />
              <span className="text-body-sm text-snow">
                Lista privada (só você vê)
              </span>
            </label>

            {error && (
              <div role="alert" className="border border-signal/40 bg-signal/10 p-3 text-caption text-signal">
                {error}
              </div>
            )}

            <div className="grid gap-2 sm:flex sm:flex-wrap">
              <button type="submit" disabled={saving} aria-busy={saving} className="btn-ice">
                {saving ? "Salvando…" : "Salvar"}
              </button>
              <button type="button" disabled={saving} onClick={() => setDraft(null)} className="btn-ghost">
                Cancelar
              </button>
              {inList && (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  disabled={saving}
                  className="btn-ghost text-signal sm:ml-auto"
                >
                  Remover
                </button>
              )}
            </div>
          </form>
        </SharedModal>
      )}
    </>
  );
}
