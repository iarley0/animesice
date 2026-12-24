"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "@/runtime/link";
import { useRouter } from "@/runtime/navigation";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/time";
import { NotificationCategoryIcon } from "@/components/common/NotificationCategoryIcon";
import { notificationCategoryMeta } from "@/lib/notification-categories";
import { NOTIFICATION_LABELS } from "@/components/common/NotificationPreferencesSection";
import type {
  NotificationGroupSummary,
  NotificationItem,
  NotificationType,
} from "@/types";

const SAFE_INTERNAL_PATH_RE = /^\/(?!\/)[^\s\\]*$/;

function resolveSafeTargetUrl(item: NotificationItem): string {
  const candidate = item.targetUrl ?? item.deepLink ?? item.linkUrl ?? "";
  if (candidate && SAFE_INTERNAL_PATH_RE.test(candidate.trim())) {
    return candidate.trim();
  }
  return "/notificacoes";
}

function labelForType(type: string): string {
  return NOTIFICATION_LABELS[type as NotificationType] || "Outros avisos";
}

export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [groups, setGroups] = useState<NotificationGroupSummary[]>([]);
  const [marking, setMarking] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [activeType, setActiveType] = useState<string>("ALL");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loadingList, setLoadingList] = useState(false);

  const unreadFilterRef = useRef<HTMLButtonElement | null>(null);
  const confirmTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  const loadNotifications = useCallback(
    async (opts?: { unread?: boolean; type?: string }) => {
      if (!user) return;
      setLoadingList(true);
      setError("");
      try {
        const res = await api.listNotifications(
          1,
          50,
          opts?.unread ?? unreadOnly,
          undefined,
          {
            groupBy: "type",
            ...(opts?.type && opts.type !== "ALL" ? { type: opts.type } : {}),
          },
        );
        setNotifications(res.data ?? []);
        setGroups(res.groups ?? []);
        setUnreadCount(res.unreadCount ?? 0);
      } catch {
        setError("Erro ao carregar notificações.");
      } finally {
        setLoadingList(false);
      }
    },
    [user, unreadOnly],
  );

  useEffect(() => {
    if (!user) return;
    void loadNotifications({ unread: unreadOnly, type: activeType });
  }, [user, unreadOnly, activeType, loadNotifications]);

  useEffect(() => {
    if (!confirmOpen) return;
    cancelButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setConfirmOpen(false);
        confirmTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmOpen]);

  const displayedGroups = useMemo<NotificationGroupSummary[]>(() => {
    if (groups.length > 0) {
      return groups.filter((g) => g.items.length > 0);
    }
    const byKey = new Map<string, NotificationGroupSummary>();
    for (const item of notifications) {
      const key = item.groupKey ?? item.type;
      const existing = byKey.get(key);
      if (existing) {
        existing.count += 1;
        if (!item.read) existing.unreadCount += 1;
        existing.items.push(item);
      } else {
        byKey.set(key, {
          type: item.type,
          groupKey: key,
          count: 1,
          unreadCount: item.read ? 0 : 1,
          items: [item],
        });
      }
    }
    return Array.from(byKey.values());
  }, [groups, notifications]);

  const filterChips = useMemo(() => {
    const source = groups.length > 0 ? groups : displayedGroups;
    return source
      .filter((g) => g.count > 0 || g.unreadCount > 0)
      .map((g) => ({
        key: g.groupKey,
        label: labelForType(g.type),
        unread: g.unreadCount,
      }));
  }, [groups, displayedGroups]);

  async function handleNotificationClick(item: NotificationItem) {
    const targetUrl = resolveSafeTargetUrl(item);
    if (!item.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
      );
      setGroups((prev) =>
        prev.map((group) =>
          group.groupKey === (item.groupKey ?? item.type)
            ? {
                ...group,
                unreadCount: Math.max(0, group.unreadCount - 1),
                items: group.items.map((n) =>
                  n.id === item.id ? { ...n, read: true } : n,
                ),
              }
            : group,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await api.markNotificationRead(item.id);
      } catch {
        setError("Não foi possível marcar a notificação como lida.");
      }
    }
    if (targetUrl && targetUrl !== "/notificacoes") {
      router.push(targetUrl);
    }
  }

  async function confirmMarkAllRead() {
    setMarking(true);
    setError("");
    setStatusMessage("");
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setGroups((prev) =>
        prev.map((group) => ({
          ...group,
          unreadCount: 0,
          items: group.items.map((n) => ({ ...n, read: true })),
        })),
      );
      setUnreadCount(0);
      setConfirmOpen(false);
      setStatusMessage("Todas as notificações foram marcadas como lidas.");
      requestAnimationFrame(() => {
        unreadFilterRef.current?.focus();
      });
    } catch {
      setError("Erro ao marcar notificações como lidas.");
    } finally {
      setMarking(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-8 text-mist">
        Carregando...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-8 text-mist">
        <Link
          href="/login"
          className="text-ice underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          Entre
        </Link>{" "}
        para ver notificações.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shelf px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="shelf-label">
          Notificações{" "}
          {unreadCount > 0 && (
            <span className="shelf-label-data">{unreadCount} não lidas</span>
          )}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            ref={unreadFilterRef}
            type="button"
            aria-pressed={unreadOnly}
            aria-label="Filtrar apenas notificações não lidas"
            onClick={() => setUnreadOnly((prev) => !prev)}
            className={`btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
              unreadOnly ? "border-ice bg-ice/10 text-ice" : ""
            }`}
          >
            {unreadOnly ? "Mostrando não lidas" : "Somente não lidas"}
          </button>
          {unreadCount > 0 && (
            <button
              ref={confirmTriggerRef}
              type="button"
              disabled={marking}
              aria-busy={marking}
              aria-label="Marcar todas as notificações como lidas"
              onClick={() => setConfirmOpen(true)}
              className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              Marcar todas como lidas
            </button>
          )}
        </div>
      </div>

      {filterChips.length > 0 && (
        <nav
          aria-label="Filtrar notificações por tipo"
          className="mb-6 flex flex-wrap gap-2"
        >
          <button
            type="button"
            aria-pressed={activeType === "ALL"}
            onClick={() => setActiveType("ALL")}
            className={`min-h-11 rounded border px-3 py-1.5 font-mono text-caption uppercase tracking-wider motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
              activeType === "ALL"
                ? "border-ice bg-ice/15 text-ice"
                : "border-hairline bg-panel text-mist hover:border-ice/50 hover:text-ice"
            }`}
          >
            Todas ({unreadCount})
          </button>
          {filterChips.map((chip) => {
            const selected = activeType === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={selected}
                aria-label={`Filtrar por ${chip.label}, ${chip.unread} não lidas`}
                onClick={() => setActiveType(selected ? "ALL" : chip.key)}
                className={`min-h-11 rounded border px-3 py-1.5 font-mono text-caption uppercase tracking-wider motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                  selected
                    ? "border-ice bg-ice/15 text-ice"
                    : "border-hairline bg-panel text-mist hover:border-ice/50 hover:text-ice"
                }`}
              >
                {chip.label}
                {chip.unread > 0 && (
                  <span className="ml-1.5 rounded bg-ice px-1.5 py-0.5 text-ink tabular-nums">
                    {chip.unread}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      {error && (
        <p
          role="alert"
          className="mb-4 rounded border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal"
        >
          {error}
        </p>
      )}
      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          className="mb-4 rounded border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice"
        >
          {statusMessage}
        </p>
      )}

      {loadingList ? (
        <p role="status" className="text-body-sm text-mist">
          Atualizando notificações...
        </p>
      ) : displayedGroups.length === 0 ? (
        <p className="text-body-sm text-mist">
          {unreadOnly
            ? "Você não tem notificações não lidas."
            : "Sem notificações por aqui."}
        </p>
      ) : (
        <div className="space-y-6">
          {displayedGroups.map((group) => (
            <section
              key={group.groupKey}
              aria-labelledby={`group-heading-${group.groupKey}`}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                <h2
                  id={`group-heading-${group.groupKey}`}
                  className="font-display text-xl text-snow"
                >
                  {labelForType(group.type)}
                </h2>
                <span className="font-mono text-caption text-mist tabular-nums">
                  {group.unreadCount > 0
                    ? `${group.unreadCount} não lidas · ${group.count} exibidas`
                    : `${group.count} ${group.count === 1 ? "item" : "itens"}`}
                </span>
              </div>

              {group.items.map((n) => {
                const categoryMeta = notificationCategoryMeta(n.adminCategory);
                const targetUrl = resolveSafeTargetUrl(n);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void handleNotificationClick(n)}
                    aria-label={`${n.read ? "Lida" : "Não lida"}: ${n.title}. Abrir destino`}
                    className={`block w-full rounded border p-4 text-left motion-safe:transition-colors hover:border-ice active:bg-ice/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                      n.read
                        ? "border-hairline bg-panel"
                        : "border-ice/50 bg-ice/5"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {categoryMeta && n.adminCategory ? (
                        <span
                          className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-caption uppercase tracking-wider ${categoryMeta.chipClass}`}
                        >
                          <NotificationCategoryIcon
                            category={n.adminCategory}
                            className="h-3.5 w-3.5"
                          />
                          {categoryMeta.label}
                        </span>
                      ) : !n.read ? (
                        <span className="inline-flex items-center rounded bg-ice/20 px-2 py-0.5 font-mono text-caption uppercase tracking-wider text-ice">
                          Nova
                        </span>
                      ) : (
                        <span />
                      )}
                      <span className="font-mono text-caption text-mist">
                        {formatDateTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 font-sans text-body font-medium text-ice">
                      {n.title}
                    </p>
                    {n.body && (
                      <p className="mt-1 text-body-sm text-mist">{n.body}</p>
                    )}
                    {targetUrl !== "/notificacoes" && (
                      <p className="mt-2 font-mono text-caption text-mist/80">
                        Abrir → {targetUrl}
                      </p>
                    )}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      )}

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !marking) {
              setConfirmOpen(false);
              confirmTriggerRef.current?.focus();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mark-all-dialog-title"
            aria-describedby="mark-all-dialog-desc"
            className="w-full max-w-md rounded-md border border-hairline bg-panel p-6 shadow-2xl"
          >
            <h2
              id="mark-all-dialog-title"
              className="font-display text-xl text-snow"
            >
              Marcar todas como lidas?
            </h2>
            <p
              id="mark-all-dialog-desc"
              className="mt-2 text-body-sm text-mist"
            >
              Você tem {unreadCount}{" "}
              {unreadCount === 1
                ? "notificação não lida"
                : "notificações não lidas"}
              . Deseja marcar todas como lidas agora?
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                ref={cancelButtonRef}
                type="button"
                disabled={marking}
                onClick={() => {
                  setConfirmOpen(false);
                  confirmTriggerRef.current?.focus();
                }}
                className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={marking}
                aria-busy={marking}
                onClick={() => void confirmMarkAllRead()}
                className="btn-ice min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                {marking ? "Marcando…" : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
