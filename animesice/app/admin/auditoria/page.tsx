"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import type { AuditLogItem } from "@/lib/api";

const RESOURCE_TYPES = ["User", "AdminAuditLog", "Episode"];
type AuditTab = "access" | "mutations";

const LOAD_TIMEOUT_MS = 15000;

export default function AdminAuditPage() {
  const { user } = useAuth();
  const isSuperadmin = user?.role === "SUPERADMIN";
  const [tab, setTab] = useState<AuditTab>("access");
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resourceType, setResourceType] = useState("User");
  const [days, setDays] = useState(7);
  const abortRef = useRef<AbortController | null>(null);

  const loadLogs = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS);
    setLoading(true);
    setLogs([]);
    setError(null);
    try {
      const data = tab === "access" ? await api.adminGetSensitiveAccess(resourceType, days, controller.signal) : await api.adminGetMutationLogs(days, controller.signal);
      if (abortRef.current === controller) {
        setLogs(data);
      }
    } catch (e) {
      if (abortRef.current === controller) {
        if (controller.signal.aborted) {
          setError("Tempo esgotado ao carregar logs.");
        } else {
          setError(e instanceof ApiError ? e.message : "Erro ao carregar logs.");
        }
      }
    } finally {
      clearTimeout(timer);
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }, [tab, resourceType, days]);

  useEffect(() => {
    if (!isSuperadmin) return;
    loadLogs();
  }, [isSuperadmin, loadLogs]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );

  if (!isSuperadmin) {
    return <div className="mt-2 border border-signal/40 bg-signal/10 p-4 text-body-sm text-signal">Acesso restrito a SUPERADMIN.</div>;
  }

  return (
    <>
      <div className="mb-2 flex items-center gap-3">
        <h1 className="font-display text-display-xl text-snow">Auditoria</h1>
        <span className="badge badge-muted">
          <span className="badge-dot bg-ice" />
          {logs.length} registros
        </span>
      </div>
      <p className="text-body-sm text-mist">Logs de acesso a dados sensíveis e ações administrativas.</p>

      <div className="mt-4 flex gap-2">
        <button type="button" onClick={() => setTab("access")} className={tab === "access" ? "btn-ice text-caption" : "btn-ghost text-caption"}>
          Acessos sensíveis
        </button>
        <button type="button" onClick={() => setTab("mutations")} className={tab === "mutations" ? "btn-ice text-caption" : "btn-ghost text-caption"}>
          Mutações (CRUD)
        </button>
      </div>

      {error && <div role="alert" className="mt-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">{error}</div>}

      <div className="mt-4 flex flex-wrap gap-3">
        {tab === "access" && (
          <div>
            <label htmlFor="audit-recurso" className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist">
              Recurso
            </label>
            <select id="audit-recurso" value={resourceType} onChange={(e) => setResourceType(e.target.value)} className="field">
              {RESOURCE_TYPES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="audit-dias" className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist">
            Período (dias)
          </label>
          <select id="audit-dias" value={days} onChange={(e) => setDays(parseInt(e.target.value, 10))} className="field">
            {[1, 7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>
                {d} {d === 1 ? "dia" : "dias"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="admin-empty mt-4">Carregando logs...</div>
      ) : error ? null : logs.length === 0 ? (
        <div className="admin-empty mt-4">Nenhum log encontrado no período.</div>
      ) : (
        <div className="mt-4 border border-hairline md:overflow-x-auto">
          <table className="admin-table admin-table-responsive">
            <thead>
              <tr>
                <th>Ação</th>
                <th>Recurso</th>
                <th>ID Recurso</th>
                <th>Admin</th>
                <th>Role</th>
                <th>IP</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td data-label="Ação" className="text-ice">
                    {log.action}
                    {log.status === "FAILED" && <span className="ml-2 badge badge-signal">Falhou</span>}
                  </td>
                  <td data-label="Recurso" className="text-mist">
                    {log.resourceType}
                  </td>
                  <td data-label="ID Recurso" className="text-mist">
                    <code className="text-caption">{log.resourceId ?? "—"}</code>
                  </td>
                  <td data-label="Admin" className="text-snow">
                    {log.admin?.email ?? "—"}
                  </td>
                  <td data-label="Role">
                    <span className="badge badge-muted">{log.admin?.role ?? "—"}</span>
                  </td>
                  <td data-label="IP">
                    <code className="text-mist">{log.ipAddress ?? "—"}</code>
                  </td>
                  <td data-label="Data" className="text-caption text-mist">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString("pt-BR") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
