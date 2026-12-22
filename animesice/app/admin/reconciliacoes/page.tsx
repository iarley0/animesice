'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  api,
  type WatchtowerReconciliationItem,
  type WatchtowerReconciliationListResponse,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function AdminReconciliacoesPage() {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Verificando permissões...</p>;
  if (user?.role !== 'SUPERADMIN') {
    return <div className="mt-2 border border-signal/40 bg-signal/10 p-4 text-body-sm text-signal">Acesso restrito a SUPERADMIN.</div>;
  }
  return <PendingReviews />;
}

function PendingReviews() {
  const [items, setItems] = useState<WatchtowerReconciliationItem[]>([]);
  const [meta, setMeta] = useState<
    WatchtowerReconciliationListResponse['meta'] | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.watchtowerListReconciliations({
        status: 'PENDING',
        page: 1,
        limit: 50,
      });
      setItems(Array.isArray(response?.data) ? response.data : []);
      setMeta(response?.meta ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar revisões',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  async function resolveLocal(reviewId: string, candidateAnimeId: string) {
    const trimmed = candidateAnimeId.trim();
    if (!trimmed) return;
    setBusyId(reviewId);
    setError(null);
    try {
      await api.watchtowerResolveLocalReconciliation(reviewId, trimmed);
      await loadReviews();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao aprovar candidato',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function rejectReview(reviewId: string) {
    setBusyId(reviewId);
    setError(null);
    try {
      await api.watchtowerRejectReconciliation(reviewId);
      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao rejeitar revisão');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Reconciliações pendentes</h1>
          <p className="text-sm text-zinc-400">
            Selecione o candidato local correto para a temporada ou rejeite a
            sugestão.
            {meta
              ? ` (${meta.total} pendente${meta.total === 1 ? '' : 's'})`
              : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadReviews()}
          className="min-h-11 rounded border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800"
        >
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded border border-red-700/60 bg-red-950/40 p-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-400">Carregando revisões...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-zinc-400">
          Nenhuma revisão pendente encontrada.
        </p>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const localCandidates = item.scopeKey !== 'source:schedule-sync:global' && Array.isArray(item.candidates)
              ? item.candidates.filter(
                  (c): c is typeof c & { id: string } =>
                    typeof c?.id === 'string' && c.id.trim().length > 0,
                )
              : [];
            return (
              <div
                key={item.id}
                className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      Anime base: <code>{item.animeId}</code>
                    </p>
                    <p className="text-xs text-zinc-400">
                      Escopo: <code>{item.scopeKey}</code> · Temporada:{' '}
                      {item.incomingSnapshot?.season ?? '—'} · Fonte:{' '}
                      {item.incomingSnapshot?.sourceId ?? '—'}
                    </p>
                    {item.reason && (
                      <p className="mt-1 text-xs text-amber-300">
                        {item.reason}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void rejectReview(item.id)}
                    className="min-h-11 rounded border border-zinc-700 px-3 py-1 text-xs hover:bg-zinc-800 disabled:opacity-50"
                  >
                    Rejeitar
                  </button>
                </div>

                {localCandidates.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Revisão externa sem candidatos locais compatíveis.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {localCandidates.map((cand) => (
                      <div
                        key={cand.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-sm"
                      >
                        <div>
                          <span className="font-medium">
                            {cand.title ?? cand.slug ?? cand.id}
                          </span>
                          <span className="ml-2 text-xs text-zinc-400">
                            ({cand.slug ?? cand.id}
                            {cand.anilistId
                              ? ` · AniList ${cand.anilistId}`
                              : ''}
                            )
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void resolveLocal(item.id, cand.id)}
                          className="min-h-11 rounded bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          Selecionar candidato
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
