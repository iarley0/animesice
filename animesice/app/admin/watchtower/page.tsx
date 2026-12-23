"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import type { WatchtowerJobItem, WatchtowerStatus } from "@/lib/api";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { SearchField } from "@/components/ui/SearchField";

const LOAD_TIMEOUT_MS = 15000;
const AUTO_REFRESH_MS = 5000;
const STATUS_COLUMNS = ["PENDING", "RUNNING", "DONE", "FAILED", "DEAD"] as const;
const JOB_TYPES = [
  "EXTRACT_EPISODE",
  "REPAIR_EPISODE",
  "SCAN_CATALOG",
  "CHECK_RELEASES",
  "DISCOVER_SEASON",
  "SYNC_AIRING",
  "GAP_CHECK",
  "BACKFILL_ANILIST",
  "SYNC_SCHEDULES",
  "REPAIR_SWEEP",
] as const;

export default function AdminWatchtowerPage() {
  const { user } = useAuth();
  const isSuperadmin = user?.role === "SUPERADMIN";
  const [status, setStatus] = useState<WatchtowerStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actioning, setActioning] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [checkSlug, setCheckSlug] = useState("");
  const [syncCursor, setSyncCursor] = useState<string>();
  const [scanForce, setScanForce] = useState(false);

  const [jobsList, setJobsList] = useState<WatchtowerJobItem[]>([]);
  const [jobsMeta, setJobsMeta] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });
  const [jobStatusFilter, setJobStatusFilter] = useState("");
  const [jobTypeFilter, setJobTypeFilter] = useState("");
  const [jobSearch, setJobSearch] = useState("");
  const [jobPage, setJobPage] = useState(1);
  const [jobsLoading, setJobsLoading] = useState(false);

  const [bulkCancelType, setBulkCancelType] = useState("SCAN_CATALOG");
  const [bulkRetrySlug, setBulkRetrySlug] = useState("");

  const abortRef = useRef<AbortController | null>(null);

  const loadStatus = useCallback(async (silent = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS);
    if (!silent) setLoading(true);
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
        if (!silent) setLoading(false);
      }
    }
  }, []);

  const loadJobs = useCallback(async () => {
    if (!isSuperadmin) return;
    setJobsLoading(true);
    try {
      const res = await api.watchtowerListJobs({
        status: jobStatusFilter || undefined,
        type: jobTypeFilter || undefined,
        search: jobSearch.trim() || undefined,
        page: jobPage,
        limit: 25,
      });
      setJobsList(res.data);
      setJobsMeta(res.meta);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao listar jobs.");
    } finally {
      setJobsLoading(false);
    }
  }, [isSuperadmin, jobStatusFilter, jobTypeFilter, jobSearch, jobPage]);

  useEffect(() => {
    if (!isSuperadmin) return;
    void loadStatus();
  }, [isSuperadmin, loadStatus]);

  useEffect(() => {
    if (!isSuperadmin) return;
    const timer = setTimeout(() => {
      void loadJobs();
    }, jobSearch ? 300 : 0);
    return () => clearTimeout(timer);
  }, [isSuperadmin, loadJobs, jobSearch]);

  useEffect(() => {
    if (!isSuperadmin || !autoRefresh) return;
    const id = setInterval(() => {
      void loadStatus(true);
      void loadJobs();
    }, AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [isSuperadmin, autoRefresh, loadStatus, loadJobs]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );

  async function runAction(label: string, fn: () => Promise<string>) {
    setActioning(true);
    setActionMsg(null);
    setError(null);
    try {
      const msg = await fn();
      setActionMsg(msg);
      await Promise.all([loadStatus(true), loadJobs()]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : `Erro ao executar ${label}.`);
    } finally {
      setActioning(false);
    }
  }

  async function handleCheck() {
    const slug = checkSlug.trim();
    if (!slug) return;
    await runAction("check", async () => {
      const data = await api.watchtowerCheck(slug);
      const animeLabel = data?.anime?.trim() || slug;
      return `Check: ${animeLabel} — ${typeof data?.enqueued === "number" ? data.enqueued : 0} job(s) enfileirado(s).`;
    });
  }

  async function handleRetry(jobId: string) {
    await runAction("retry", async () => {
      const res = await api.watchtowerRetryJob(jobId);
      return res.ok ? `Job ${jobId} reenfileirado.` : `Falha ao reenfileirar ${jobId}.`;
    });
  }

  async function handlePrioritize(jobId: string) {
    await runAction("prioritize", async () => {
      const res = await api.watchtowerPrioritizeJob(jobId);
      return res.ok ? `Job ${jobId} priorizado (MANUAL_URGENT).` : `Não foi possível priorizar ${jobId}.`;
    });
  }

  async function handleDeleteJob(jobId: string) {
    await runAction("delete", async () => {
      const res = await api.watchtowerDeleteJob(jobId);
      return res.ok ? `Job ${jobId} removido.` : `Não foi possível remover ${jobId}.`;
    });
  }

  async function handleToggleSource(sourceId: string, currentlyDisabled: boolean) {
    await runAction("toggle", async () => {
      const res = await api.watchtowerToggleSource(sourceId, !currentlyDisabled);
      return `Fonte ${sourceId}: ${res.disabled ? "desativada" : "ativada"}.`;
    });
  }

  async function handleDiscover() {
    await runAction("discover", async () => {
      const res = await api.watchtowerDiscover();
      return "queued" in res
        ? "Descoberta de temporada enfileirada."
        : `Temporada: ${res.created} anime(s) descoberto(s).`;
    });
  }

  async function handleRepair() {
    await runAction("repair", async () => {
      await api.watchtowerRepair();
      return "Varredura de reparo enfileirada.";
    });
  }

  async function handleScanAll() {
    await runAction("scan-all", async () => {
      await api.watchtowerScanAll(scanForce);
      return `Scan de catálogo enfileirado (force=${scanForce ? "true" : "false"}).`;
    });
  }

  async function handleBackfillAnilist() {
    await runAction("backfill-anilist", async () => {
      await api.watchtowerBackfillAnilist();
      return "Backfill AniList enfileirado.";
    });
  }

  async function handleSyncSchedules() {
    await runAction("sync-schedules", async () => {
      await api.watchtowerSyncSchedules(syncCursor);
      setSyncCursor(undefined);
      return "Sincronização de horários enfileirada.";
    });
  }

  async function handleBulkPurgeDead() {
    if (!window.confirm("Remover todos os jobs com status DEAD?")) return;
    await runAction("purge-dead", async () => {
      const res = await api.watchtowerBulkJobs({ action: "purge-dead" });
      return `${res.count} job(s) DEAD removido(s).`;
    });
  }

  async function handleBulkCancelPending() {
    if (!window.confirm(`Cancelar todos os jobs PENDING do tipo ${bulkCancelType}?`)) return;
    await runAction("cancel-pending-by-type", async () => {
      const res = await api.watchtowerBulkJobs({
        action: "cancel-pending-by-type",
        type: bulkCancelType,
      });
      return `${res.count} job(s) PENDING de ${bulkCancelType} cancelado(s).`;
    });
  }

  async function handleBulkRetrySlug() {
    const slug = bulkRetrySlug.trim();
    if (!slug) return;
    await runAction("retry-dead-by-slug", async () => {
      const res = await api.watchtowerBulkJobs({
        action: "retry-dead-by-slug",
        slug,
      });
      return `${res.count} job(s) DEAD/FAILED reenfileirado(s) para "${slug}".`;
    });
  }

  if (!isSuperadmin) {
    return (
      <div className="mt-2 border border-signal/40 bg-signal/10 p-4 text-body-sm text-signal">
        Acesso restrito a SUPERADMIN.
      </div>
    );
  }

  const jobStats = status?.jobs;
  const jobCards = jobStats
    ? [
        { label: "Pendentes", value: jobStats.PENDING ?? 0, color: "text-snow" },
        { label: "Rodando", value: jobStats.RUNNING ?? 0, color: "text-ice" },
        { label: "Concluídos", value: jobStats.DONE ?? 0, color: "text-ice/60" },
        { label: "Falhados", value: jobStats.FAILED ?? 0, color: "text-signal" },
        { label: "Mortos", value: jobStats.DEAD ?? 0, color: "text-signal" },
        {
          label: "DONE (15 min)",
          value: status?.doneLast15Min ?? 0,
          sub: `${status?.donePerMinLast15Min ?? 0}/min`,
          color: "text-ice",
        },
      ]
    : [];

  const matrixTypes = Object.keys(status?.byTypeStatus ?? {}).sort();

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-display-xl text-snow">Watchtower</h1>
        <span className="badge badge-ice">
          <span className={`badge-dot bg-ice ${autoRefresh ? "animate-blink" : "opacity-40"}`} />
          {autoRefresh ? "Auto-refresh 5s" : "Pausado"}
        </span>
        <button
          type="button"
          onClick={() => setAutoRefresh((prev) => !prev)}
          aria-pressed={autoRefresh}
          className="btn-ghost btn-sm"
        >
          {autoRefresh ? "Pausar" : "Retomar"}
        </button>
        <button
          type="button"
          onClick={() => {
            void loadStatus();
            void loadJobs();
          }}
          disabled={loading || actioning}
          className="btn-ghost btn-sm"
        >
          Atualizar agora
        </button>
      </div>
      <p className="text-body-sm text-mist">Fila de jobs, matriz por tipo, fontes de conteúdo e operações assíncronas.</p>

      {error && (
        <div role="alert" className="mt-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
          {error}
        </div>
      )}
      {actionMsg && (
        <div role="status" className="mt-4 border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice">
          {actionMsg}
        </div>
      )}

      {loading ? (
        <div className="admin-empty mt-4">Carregando status...</div>
      ) : !status ? null : (
        <>
          {/* Cards de fila */}
          <section className="mt-6">
            <h2 className="shelf-label">Fila de Jobs</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {jobCards.map((c) => (
                <div key={c.label} className="admin-stat">
                  <p className="font-mono text-caption uppercase tracking-wider text-mist">{c.label}</p>
                  <p className={`mt-1.5 font-display text-display-lg tabular-nums ${c.color}`}>
                    {(c.value ?? 0).toLocaleString("pt-BR")}
                  </p>
                  {"sub" in c && c.sub ? <p className="text-caption text-mist">{c.sub}</p> : null}
                </div>
              ))}
            </div>
          </section>

          {/* Matriz type x status */}
          {matrixTypes.length > 0 && (
            <section className="mt-6">
              <h2 className="shelf-label">Matriz Tipo × Status</h2>
              <div className="mt-3 overflow-x-auto border border-hairline">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Tipo</th>
                      {STATUS_COLUMNS.map((st) => (
                        <th key={st} className="text-right">{st}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixTypes.map((type) => (
                      <tr key={type}>
                        <td><code className="text-caption text-snow">{type}</code></td>
                        {STATUS_COLUMNS.map((st) => {
                          const count = status.byTypeStatus?.[type]?.[st] ?? 0;
                          return (
                            <td
                              key={st}
                              className={`text-right tabular-nums ${
                                count === 0
                                  ? "text-mist/40"
                                  : st === "DEAD" || st === "FAILED"
                                    ? "text-signal"
                                    : st === "RUNNING"
                                      ? "text-ice"
                                      : "text-snow"
                              }`}
                            >
                              {count}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Jobs RUNNING atuais */}
          <section className="mt-6">
            <h2 className="shelf-label">
              Em execução agora <span className="shelf-label-data">{status.runningJobs?.length ?? 0}</span>
            </h2>
            {!status.runningJobs?.length ? (
              <div className="admin-empty mt-2">Nenhum job em execução.</div>
            ) : (
              <div className="mt-3 overflow-x-auto border border-hairline">
                <table className="admin-table admin-table-responsive">
                  <thead>
                    <tr>
                      <th>Tipo</th>
                      <th>Chave</th>
                      <th>Worker</th>
                      <th>Prioridade</th>
                      <th>Locked At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {status.runningJobs.map((job) => (
                      <tr key={job.id}>
                        <td data-label="Tipo"><code className="text-caption text-ice">{job.type}</code></td>
                        <td data-label="Chave"><code className="break-all text-caption text-mist">{job.dedupeKey}</code></td>
                        <td data-label="Worker"><code className="text-caption text-mist">{job.lockedBy ?? "—"}</code></td>
                        <td data-label="Prioridade" className="tabular-nums text-caption text-snow">{job.priority}</td>
                        <td data-label="Locked At" className="whitespace-nowrap text-caption text-mist">
                          {job.lockedAt ? new Date(job.lockedAt).toLocaleString("pt-BR") : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Ações em lote */}
          <section className="mt-6">
            <h2 className="shelf-label">Ações em lote</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="admin-card p-4">
                <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Limpar DEAD</h3>
                <p className="mt-1 text-caption text-mist">Remove todos os jobs mortos da fila.</p>
                <button type="button" onClick={handleBulkPurgeDead} disabled={actioning} className="btn-ghost text-signal mt-3">
                  Limpar DEAD
                </button>
              </div>
              <div className="admin-card p-4">
                <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Cancelar PENDING por tipo</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    aria-label="Tipo de job para cancelar"
                    className="field flex-1"
                    value={bulkCancelType}
                    onChange={(e) => setBulkCancelType(e.target.value)}
                  >
                    {JOB_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <button type="button" onClick={handleBulkCancelPending} disabled={actioning} className="btn-ghost text-signal">
                    Cancelar
                  </button>
                </div>
              </div>
              <div className="admin-card p-4">
                <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Retry DEAD por slug</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={bulkRetrySlug}
                    onChange={(e) => setBulkRetrySlug(e.target.value)}
                    placeholder="slug do anime..."
                    aria-label="Slug para retry em lote"
                    className="field flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleBulkRetrySlug}
                    disabled={actioning || !bulkRetrySlug.trim()}
                    className="btn-ice"
                  >
                    Re-tentar
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Tabela paginada de jobs */}
          <section className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="shelf-label">
                Jobs da fila <span className="shelf-label-data">{jobsMeta.total}</span>
              </h2>
              {jobsLoading && <span className="text-caption text-mist">Atualizando...</span>}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                aria-label="Filtrar por status"
                className="field"
                value={jobStatusFilter}
                onChange={(e) => {
                  setJobStatusFilter(e.target.value);
                  setJobPage(1);
                }}
              >
                <option value="">Todos os status</option>
                {STATUS_COLUMNS.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <select
                aria-label="Filtrar por tipo"
                className="field"
                value={jobTypeFilter}
                onChange={(e) => {
                  setJobTypeFilter(e.target.value);
                  setJobPage(1);
                }}
              >
                <option value="">Todos os tipos</option>
                {JOB_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <SearchField
                placeholder="Buscar slug ou dedupeKey..."
                aria-label="Buscar jobs por slug ou dedupeKey"
                value={jobSearch}
                onChange={(e) => {
                  setJobSearch(e.target.value);
                  setJobPage(1);
                }}
              />
            </div>

            {jobsList.length === 0 ? (
              <div className="admin-empty mt-3">Nenhum job encontrado com os filtros atuais.</div>
            ) : (
              <>
                <div className="mt-3 overflow-x-auto border border-hairline">
                  <table className="admin-table admin-table-responsive">
                    <thead>
                      <tr>
                        <th>Tipo / Chave</th>
                        <th>Status</th>
                        <th>Prio</th>
                        <th>Tent.</th>
                        <th>Último erro</th>
                        <th>Atualizado</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobsList.map((job) => (
                        <tr key={job.id}>
                          <td data-label="Tipo / Chave">
                            <div className="font-mono text-caption text-snow">{job.type}</div>
                            <code className="break-all text-caption text-mist">{job.dedupeKey}</code>
                          </td>
                          <td data-label="Status">
                            <span className={job.status === "DEAD" || job.status === "FAILED" ? "badge badge-signal" : "badge badge-ice"}>
                              {job.status}
                            </span>
                          </td>
                          <td data-label="Prio" className="tabular-nums text-caption text-snow">{job.priority}</td>
                          <td data-label="Tent." className="tabular-nums text-caption text-mist">
                            {job.attempts}/{job.maxAttempts}
                          </td>
                          <td data-label="Último erro" className="max-w-md">
                            {job.lastError ? (
                              <pre className="whitespace-pre-wrap break-words font-mono text-caption text-signal">
                                {job.lastError}
                              </pre>
                            ) : (
                              <span className="text-mist">—</span>
                            )}
                          </td>
                          <td data-label="Atualizado" className="whitespace-nowrap text-caption text-mist">
                            {new Date(job.updatedAt).toLocaleString("pt-BR")}
                          </td>
                          <td data-label="Ações">
                            <div className="flex flex-wrap gap-2">
                              {job.status !== "RUNNING" && (
                                <button
                                  type="button"
                                  onClick={() => handlePrioritize(job.id)}
                                  disabled={actioning}
                                  className="admin-tab"
                                  aria-label={`Priorizar job ${job.id}`}
                                >
                                  Priorizar
                                </button>
                              )}
                              {(job.status === "DEAD" || job.status === "FAILED") && (
                                <button
                                  type="button"
                                  onClick={() => handleRetry(job.id)}
                                  disabled={actioning}
                                  className="admin-tab"
                                  aria-label={`Reenfileirar job ${job.id}`}
                                >
                                  Retry
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteJob(job.id)}
                                disabled={actioning}
                                className="admin-tab text-signal"
                                aria-label={`Cancelar job ${job.id}`}
                              >
                                Cancelar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <PaginationControls
                  page={jobsMeta.page}
                  totalPages={jobsMeta.totalPages}
                  onPageChange={setJobPage}
                  label="Paginação da fila de jobs"
                />
              </>
            )}
          </section>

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
                          <button type="button" onClick={() => handleToggleSource(s.sourceId, s.disabled)} disabled={actioning} className="btn-ghost btn-sm">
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
            <h2 className="shelf-label">Operações manuais (assíncronas)</h2>

            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Verificar lançamentos de um anime</h3>
              <div className="mt-3 flex gap-2">
                <input type="text" value={checkSlug} onChange={(e) => setCheckSlug(e.target.value)} placeholder="slug do anime..." aria-label="Slug do anime" className="field flex-1" />
                <button type="button" onClick={handleCheck} disabled={actioning || !checkSlug.trim()} className="btn-ice">
                  {actioning ? "..." : "Forçar check"}
                </button>
              </div>
            </div>

            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Escanear catálogo de todos os animes</h3>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={scanForce} onChange={(e) => setScanForce(e.target.checked)} className="h-4 w-4 accent-ice" />
                  <span className="text-body-sm text-mist">Forçar (ignorar cache)</span>
                </label>
                <button type="button" onClick={handleScanAll} disabled={actioning} className="btn-ice">
                  {actioning ? "..." : "Escanear tudo"}
                </button>
              </div>
            </div>

            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Descoberta de temporada</h3>
              <p className="mt-1 text-caption text-mist">Busca animes da temporada atual no AniList e enfileira episódios já exibidos.</p>
              <button type="button" onClick={handleDiscover} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Forçar descoberta"}
              </button>
            </div>

            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Backfill AniList (metadados)</h3>
              <p className="mt-1 text-caption text-mist">Casa animes sem anilistId com AniList e grava year/season/formato.</p>
              <button type="button" onClick={handleBackfillAnilist} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Forçar backfill"}
              </button>
            </div>

            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Sincronizar horários (calendário)</h3>
              <p className="mt-1 text-caption text-mist">Deriva dia + hora fixa de exibição e preenche o calendário semanal.</p>
              <button type="button" onClick={handleSyncSchedules} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Sincronizar"}
              </button>
            </div>

            <div className="admin-card mt-3 p-4">
              <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Varredura de reparo</h3>
              <p className="mt-1 text-caption text-mist">Verifica episódios sem vídeo e tenta re-obter fonte.</p>
              <button type="button" onClick={handleRepair} disabled={actioning} className="btn-ice mt-3">
                {actioning ? "..." : "Forçar reparo"}
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
