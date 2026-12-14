"use client";

import { useCallback, useEffect, useState } from "react";
import { DISCORD_INVITE_URL, DiscordIcon } from "@/components/common/DiscordIcon";
import {
  ApiError,
  request,
  type DiscordLinkStatus,
  type DiscordRoleSyncStatus,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const SYNC_STATUS_LABEL: Record<
  DiscordRoleSyncStatus,
  { label: string; tone: string }
> = {
  UNLINKED: { label: "Não vinculado", tone: "border-hairline text-mist" },
  IDLE: { label: "Vinculado (sem VIP ativo)", tone: "border-mist/40 text-mist" },
  PENDING: {
    label: "Sincronizando cargo…",
    tone: "border-ice/40 bg-ice/10 text-ice",
  },
  SYNCED: {
    label: "Cargo VIP ativo no Discord",
    tone: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300",
  },
  NOT_IN_GUILD: {
    label: "Fora do servidor do Discord",
    tone: "border-amber-400/50 bg-amber-400/10 text-amber-200",
  },
  FAILED: {
    label: "Falha ao sincronizar cargo",
    tone: "border-signal/50 bg-signal/10 text-signal",
  },
};

export function DiscordLinkCard({
  hasActiveVip,
  onStatusChange,
  inviteUrlOverride,
}: {
  hasActiveVip?: boolean;
  onStatusChange?: () => Promise<unknown>;
  inviteUrlOverride?: string;
}) {
  const { user, refreshUser } = useAuth();
  const [status, setStatus] = useState<DiscordLinkStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadStatus = useCallback(async () => {
    if (!user) {
      setStatus(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await request<DiscordLinkStatus>("/discord/status");
      setStatus(res);
      setError("");
    } catch {
      setError("Não foi possível carregar o status do Discord.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function startOAuth() {
    if (busy || !user) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { url } = await request<{ url: string }>("/discord/oauth/url");
      window.location.assign(url);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível iniciar o vínculo com o Discord.",
      );
      setBusy(false);
    }
  }

  async function syncRole() {
    if (busy || !user) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const next = await request<DiscordLinkStatus>("/discord/sync", {
        method: "POST",
      });
      setStatus(next);
      setMessage(
        next.syncStatus === "SYNCED"
          ? "Cargo VIP sincronizado no Discord!"
          : next.syncStatus === "NOT_IN_GUILD"
            ? "Entre no servidor pelo link abaixo e clique em sincronizar novamente."
            : "Sincronização concluída.",
      );
      await Promise.allSettled([
        refreshUser(),
        onStatusChange ? onStatusChange() : Promise.resolve(),
      ]);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível sincronizar o cargo agora.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    if (busy || !user) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const next = await request<DiscordLinkStatus>("/discord/link", {
        method: "DELETE",
      });
      setStatus(next);
      setMessage("Conta do Discord desvinculada.");
      await Promise.allSettled([
        refreshUser(),
        onStatusChange ? onStatusChange() : Promise.resolve(),
      ]);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível desvincular o Discord.",
      );
    } finally {
      setBusy(false);
    }
  }

  const inviteUrl = inviteUrlOverride || status?.inviteUrl || DISCORD_INVITE_URL;
  const effectiveSync = status?.syncStatus ?? "UNLINKED";
  const badge = SYNC_STATUS_LABEL[effectiveSync];

  return (
    <section className="min-w-0 border border-hairline bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center border border-ice/40 bg-ice/10 text-ice">
            <DiscordIcon size={20} />
          </span>
          <div>
            <h2 className="font-display text-2xl uppercase text-snow">
              Cargo VIP no Discord
            </h2>
            <p className="text-sm text-mist">
              Vincule sua conta do Discord para receber o cargo VIP
              automaticamente ao entrar no servidor.
            </p>
          </div>
        </div>
        {user && !loading && (
          <span
            className={`inline-flex rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider ${badge.tone}`}
          >
            {badge.label}
          </span>
        )}
      </div>

      {!user && (
        <p className="mt-4 text-sm text-mist">
          Entre na sua conta AnimeSice para vincular seu Discord e sincronizar o
          cargo VIP.
        </p>
      )}

      {user && loading && (
        <div className="mt-4 h-12 animate-pulse bg-mist/10" aria-busy="true" />
      )}

      {user && !loading && status && (
        <div className="mt-4 space-y-4">
          {!status.linked ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy || status.oauthConfigured === false}
                onClick={() => void startOAuth()}
                className="inline-flex min-h-11 items-center gap-2 bg-ice px-5 font-mono text-xs font-semibold uppercase tracking-wider text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <DiscordIcon size={16} />
                {busy ? "Redirecionando…" : "Vincular Discord"}
              </button>
              <a
                href={inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center border border-hairline px-4 font-mono text-xs uppercase tracking-wider text-mist hover:border-ice hover:text-ice"
              >
                Entrar no servidor
              </a>
              {status.oauthConfigured === false && (
                <p className="text-xs text-signal">
                  Integração OAuth com Discord ainda não configurada no
                  servidor.
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border border-hairline bg-ink/60 p-4">
                <div>
                  <p className="font-mono text-xs uppercase text-mist">
                    Conta vinculada
                  </p>
                  <p className="mt-1 font-medium text-snow">
                    @{status.discordUsername || status.discordUserId}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(hasActiveVip ||
                    effectiveSync === "NOT_IN_GUILD" ||
                    effectiveSync === "PENDING" ||
                    effectiveSync === "FAILED") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void syncRole()}
                      className="min-h-11 border border-ice px-4 font-mono text-xs uppercase tracking-wider text-ice hover:bg-ice/10 disabled:opacity-50"
                    >
                      {effectiveSync === "NOT_IN_GUILD"
                        ? "Já entrei, sincronizar cargo"
                        : "Sincronizar cargo"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void unlink()}
                    className="min-h-11 border border-hairline px-4 font-mono text-xs uppercase tracking-wider text-mist hover:border-signal hover:text-signal disabled:opacity-50"
                  >
                    Desvincular
                  </button>
                </div>
              </div>

              {effectiveSync === "NOT_IN_GUILD" && (
                <div className="border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100">
                  <p>
                    Você ainda não está no servidor oficial do AnimeSice no
                    Discord. Entre pelo convite abaixo e depois clique em{" "}
                    <strong>“Já entrei, sincronizar cargo”</strong>.
                  </p>
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-11 items-center border border-amber-300/60 px-4 font-mono text-xs uppercase tracking-wider text-amber-200 hover:bg-amber-300/15"
                  >
                    Abrir convite do Discord
                  </a>
                </div>
              )}
            </>
          )}

          {message && (
            <p role="status" aria-live="polite" className="text-sm text-ice">
              {message}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-signal">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
