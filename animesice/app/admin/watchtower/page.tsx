"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import type { WatchtowerStatus } from "@/lib/api";

const LOAD_TIMEOUT_MS = 15000;

export default function AdminWatchtowerPage() {
  const { user } = useAuth();
  const isSuperadmin = user?.role === "SUPERADMIN";
  const [status, setStatus] = useState<WatchtowerStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actioning, setActioning] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [checkSlug, setCheckSlug] = useState("");
  const [syncCursor, setSyncCursor] = useState<string>();
  const [scanForce, setScanForce] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadStatus = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS);
    setLoading(true);
    setError(null);
    try {
      const data = await api.watchtowerStatus(controller.signal);
      if (abortRef.current === controller) {
        setStatus(data);
      }
    } catch (e) {
      if (abortRef.current === controller) {
        if (controller.signal.aborted) {
          setError("Tempo esgotado ao carregar status.");
        } else {
          setError(e instanceof ApiError ? e.message : "Erro ao carregar status.");
        }
      }
    } finally {
      clearTimeout(timer);
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isSuperadmin) return;
    loadStatus();
  }, [isSuperadmin, loadStatus]);

  // Aborta request pendente ao desmontar — evita setState após unmount.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );

  async function runAction(label: string, fn: () => Promise<{ data: unknown; msg: string }>) {
    setActioning(true);
    setActionMsg(null);
    setError(null);
    try {
      const { msg } = await fn();
      setActionMsg(msg);
      await loadStatus();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Erro ao executar ${label}.`);
    } finally {
      setActioning(false);
    }
  }

  async function handleTogglePause() {
    const nextPaused = !(status?.paused ?? false);
    await runAction("pause", async () => {
      const res = await api.watchtowerPause(nextPaused);
      return {
        data: res,
        msg: res.paused
          ? "Fila pausada (backfill suspenso; ações manuais urgentes continuam)."
          : "Fila retomada.",
      };
    });
  }

  async function handleCheck() {
    const slug = checkSlug.trim();
    if (!slug) return;
    await runAction("check", async () => {
      const data = await api.watchtowerCheck(slug);
      const animeLabel = data?.anime?.trim() || slug;
      const enqueuedCount = typeof data?.enqueued === "number" ? data.enqueued : 0;
      return {
        data,
        msg: `Check: ${animeLabel} — ${enqueuedCount} job(s) enfileirado(s).`,
      };
    });
  }

  async function handleRetry(jobId: string) {
    await runAction("retry", async () => {
      const res = await api.watchtowerRetryJob(jobId);
      return {
        data: res,
        msg: res.ok ? `Job ${jobId} reenfileirado.` : `Falha ao reenfileirar ${jobId}.`,
      };
    });
  }

  async function handleToggleSource(sourceId: string, currentlyDisabled: boolean) {
    await runAction("toggle", async () => {
      const res = await api.watchtowerToggleSource(sourceId, !currentlyDisabled);
      return {
        data: res,
        msg: `Fonte ${sourceId}: ${res.disabled ? "desativada" : "ativada"}.`,
      };
    });
  }

  async function handleDiscover() {
    await runAction("discover", async () => {
      const res = await api.watchtowerDiscover();
      return {
        data: res,
        msg: "queued" in res ? "Descoberta de temporada na fila ou em execução." : `Temporada: ${res.created} anime(s) descoberto(s).`,
      };
    });
  }

  async function handleRepair() {
    await runAction("repair", async () => {
      const res = await api.watchtowerRepair();
      return {
        data: res,
        msg: `Reparo: ${res.enqueued} job(s) enfileirado(s).`,
      };
    });
  }

  async function handleScanAll() {
    await runAction("scan-all", async () => {
      const res = await api.watchtowerScanAll(scanForce);
      return {
        data: res,
        msg: `Scan: ${res.scanned} analisado(s), ${res.enqueued} enfileirado(s).`,
      };
    });
  }

  async function handleBackfillAnilist() {
    await runAction("backfill-anilist", async () => {
      const res = await api.watchtowerBackfillAnilist();
      return {
        data: res,
        msg: `Backfill: ${res.matched} anime(s) casado(s) com AniList.`,
      };
    });
  }

  async function handleSyncSchedules() {
    await runAction("sync-schedules", async () => {
      const { synced } = await api.watchtowerSyncSchedules(syncCursor);
      setSyncCursor(synced.nextAfterId ?? undefined);
      return {
        data: synced,
        msg: `Sync: ${synced.synced} anime(s) sincronizado(s).${synced.continued ? " Há mais páginas." : ""}`,
      };
    });
  }

  if (!isSuperadmin) {
    return <div className="mt-2 border border-signal/40 bg-signal/10 p-4 text-body-sm text-signal">Acesso restrito a SUPERADMIN.</div>;
  }

  const jobStats = status?.jobs;
  const jobCards = jobStats
    ? [
        {
          label: "Pendentes",
          value: jobStats.PENDING ?? 0,
          color: "text-snow",
        },
        { label: "Rodando", value: jobStats.RUNNING ?? 0, color: "text-ice" },
        {
          label: "Concluídos",
          value: jobStats.DONE ?? 0,
          color: "text-ice/60",
        },
        {
          label: "Falhados",
          value: jobStats.FAILED ?? 0,
          color: "text-signal",
        },
        { label: "Mortos", value: jobStats.DEAD ?? 0, color: "text-signal" },
      ]
    : [];

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-display-xl text-snow">Watchtower</h1>
        <span className={`badge ${status?.paused ? "badge-signal" : "badge-ice"}`}>
          <span className={`badge-dot ${status?.paused ? "bg-signal" : "bg-ice animate-blink"}`} />
          {status?.paused ? "Pausada" : "Monitoramento"}
        </span>
        {status && (
          <button
            type="button"
            onClick={handleTogglePause}
            disabled={loading || actioning}
            className="btn-ghost btn-sm"
          >
            {status.paused ? "Retomar fila" : "Pausar fila"}
          </button>
        )}
        <button type="button" onClick={loadStatus} disabled={loading || actioning} className="btn-ghost btn-sm">
          Atualizar status
        </button>
      </div>
      <p className="text-body-sm text-mist">Fila de jobs, fontes de conteúdo e operações de varredura.</p>

      {error && <div role="alert" className="mt-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">{error}</div>}

      {actionMsg && <div role="status" className="mt-4 border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice">{actionMsg}</div>}

      {loading ? (
        <div className="admin-empty mt-4">Carregando status...</div>
      ) : !status ? null : (
        <>
          {/* Fila de jobs */}
          <section className="mt-6">
            <h2 className="shelf-label">Fila de Jobs</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {jobCards.map((c) => (
                <div key={c.label} className="admin-stat">
                  <p className="font-mono text-caption uppercase tracking-wider text-mist">{c.label}</p>
                  <p className={`mt-1.5 font-display text-display-lg tabular-nums ${c.color}`}>{(c.value ?? 0).toLocaleString("pt-BR")}</p>
                </div>
              ))}
            </div>
          </section>

          {!!status.retryableJobs?.length && (
            <section className="mt-6">
              <h2 className="shelf-label">Falhas recentes</h2>
              {status.retryableJobs.map((job) => (
                <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline py-2">
                  <code className="break-all text-caption text-mist">{job.type} · {job.status} · {job.id}</code>
                  <button type="button" onClick={() => handleRetry(job.id)} disabled={actioning} className="btn-ghost" aria-label={`Reenfileirar ${job.type} ${job.id}`}>
                    Reenfileirar
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* Fontes de conteúdo */}
          <section className="mt-6">
            <h2 className="shelf-label">Fontes de Conteúdo</h2>
            {status.sources.length === 0 ? (
              <div className="admin-empty">Nenhuma fonte cadastrada.</div>
            ) : (
              <div className="mt-4 border border-hairline md:overflow-x-auto">
                <table className="admin-table admin-table-responsive">
                  <thead>
                    <tr>
                      <th>Source ID</th>
                      <th>Estado</th>
                      <th>Falhas</th>
                      <th>Último check</th>
                      <th>Erro</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {status.sources.map((s) => (
                      <tr key={s.sourceId}>
                        <td data-label="Source ID">
                          <code className="text-mist">{s.sourceId}</code>
                        </td>
                        <td data-label="Estado">
                          {s.disabled ? (
                            <span className="badge badge-signal">
                              <span className="badge-dot bg-signal" />
                              Desativada
                            </span>
                          ) : (
                            <span className="badge badge-ice">
                              <span className="badge-dot bg-ice" />
                              Ativa
                            </span>
                          )}
                        </td>
                        <td data-label="Falhas" className={`tabular-nums ${(s.consecutiveFailures ?? 0) > 0 ? "text-signal" : "text-mist"}`}>
                          {s.consecutiveFailures ?? 0}
                        </td>
                        <td data-label="Último check" className="text-caption text-mist">
                          {s.lastCheckedAt ? new Date(s.lastCheckedAt).toLocaleString("pt-BR") : "—"}
                        </td>
                        <td data-label="Erro" className="max-w-xs">
                          {s.lastError ? (
                            <span className="text-caption text-signal" title={String(s.lastError)}>
                              {String(s.lastError).length > 60 ? String(s.lastError).slice(0, 60) + "..." : String(s.lastError)}
                            </span>
                          ) : (
                            <span className="text-mist">—</span>
                          )}
                        </td>
                        <td data-label="Ações">
                          <button onClick={() => handleToggleSource(s.sourceId, s.disabled)} disabled={actioning} className="btn-ghost btn-sm">
                            {s.disabled ? "Ativar" : "Desativar"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Operações */}
          <section className="mt-6">
            <h2 className="shelf-label">Operações manuais</h2>

            {/* Verificar anime */}
            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Verificar lançamentos de um anime</h3>
              <div className="mt-3 flex gap-2">
                <input type="text" value={checkSlug} onChange={(e) => setCheckSlug(e.target.value)} placeholder="slug do anime..." aria-label="Slug do anime" className="field flex-1" />
                <button onClick={handleCheck} disabled={actioning || !checkSlug.trim()} className="btn-ice">
                  {actioning ? "..." : "Forçar check"}
                </button>
              </div>
            </div>

            {/* Varredura de catálogo */}
            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Escanear catálogo de todos os animes</h3>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={scanForce} onChange={(e) => setScanForce(e.target.checked)} className="h-4 w-4 accent-ice" />
                  <span className="text-body-sm text-mist">Forçar (ignorar cache)</span>
                </label>
                <button onClick={handleScanAll} disabled={actioning} className="btn-ice">
                  {actioning ? "..." : "Escanear tudo"}
                </button>
              </div>
            </div>

            {/* Descoberta de temporada */}
            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Descoberta de temporada</h3>
              <p className="mt-1 text-caption text-mist">Busca animes da temporada atual no AniList e enfileira episódios já exibidos.</p>
              <button onClick={handleDiscover} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Forçar descoberta"}
              </button>
            </div>

            {/* Backfill de AniList */}
            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Backfill AniList (metadados)</h3>
              <p className="mt-1 text-caption text-mist">Casa animes sem anilistId com AniList e grava year/season/formato.</p>
              <button onClick={handleBackfillAnilist} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Forçar backfill"}
              </button>
            </div>

            {/* Sync de horários */}
            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Sincronizar horários (calendário)</h3>
              <p className="mt-1 text-caption text-mist">Deriva dia + hora fixa de exibição e preenche o calendário semanal.</p>
              <button onClick={handleSyncSchedules} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : syncCursor ? "Continuar sincronização" : "Sincronizar"}
              </button>
            </div>

            {/* Varredura de reparo */}
            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Varredura de reparo</h3>
              <p className="mt-1 text-caption text-mist">Verifica episódios sem vídeo e tenta re-obter fonte.</p>
              <button onClick={handleRepair} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Forçar reparo"}
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
