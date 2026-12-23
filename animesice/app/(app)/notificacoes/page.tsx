"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/time";
import { NotificationCategoryIcon } from "@/components/common/NotificationCategoryIcon";
import { notificationCategoryMeta } from "@/lib/notification-categories";
import { NOTIFICATION_LABELS } from "@/components/common/NotificationPreferencesSection";
import type { NotificationType, NotificationItem } from "@/types";

export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const [error, setError] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [marking, setMarking] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    api
      .listNotifications()
      .then((res) => {
        setNotifications(res.data);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => setError("Erro ao carregar notificações."));
  }, [user]);

  async function markRead(id: string) {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      setError("Erro ao marcar notificações.");
    }
  }

  async function markAllRead() {
    setMarking(true);
    setError("");
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      setError("Erro ao marcar notificações.");
    } finally {
      setMarking(false);
    }
  }

  if (loading)
    return (
      <div className="mx-auto max-w-shelf px-4 py-8 text-mist">
        Carregando...
      </div>
    );
  if (!user)
    return (
      <div className="mx-auto max-w-shelf px-4 py-8 text-mist">
        <Link href="/login" className="text-ice underline">
          Entre
        </Link>{" "}
        para ver notificações.
      </div>
    );

  return (
    <div className="mx-auto max-w-shelf px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="shelf-label">
          Notificações{" "}
          {unreadCount > 0 && (
            <span className="shelf-label-data">{unreadCount} novas</span>
          )}
        </h1>
        {unreadCount > 0 && (
          <button type="button" disabled={marking} aria-busy={marking} onClick={markAllRead} className="btn-ghost">
            {marking ? "Marcando…" : "Marcar todas como lidas"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {notifications.length === 0 ? (
        <p className="text-body-sm text-mist">Sem notificações.</p>
      ) : (
        <div className="space-y-2">
          {[...new Set(notifications.map((n) => n.type))].map((type) => (
            <section key={type} className="space-y-2">
              <h2 className="pt-3 font-display text-xl">
                {NOTIFICATION_LABELS[type as NotificationType] ||
                  "Outros avisos"}
              </h2>
              {notifications
                .filter((n) => n.type === type)
                .map((n) => {
                  const categoryMeta = notificationCategoryMeta(
                    n.adminCategory,
                  );
                  return (
                    <Link
                      key={n.id}
                      href={n.deepLink ?? n.linkUrl ?? "#"}
                      onClick={() => !n.read && markRead(n.id)}
                      className={`block rounded border border-hairline p-4 transition-colors hover:border-ice active:bg-ice/10 ${n.read ? "bg-panel" : "border-ice/50 bg-ice/5"}`}
                    >
                      {categoryMeta && n.adminCategory && (
                        <span
                          className={`mb-2 inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-caption uppercase tracking-wider ${categoryMeta.chipClass}`}
                        >
                          <NotificationCategoryIcon
                            category={n.adminCategory}
                            className="h-3.5 w-3.5"
                          />
                          {categoryMeta.label}
                        </span>
                      )}
                      <p className="font-sans text-body font-medium text-ice">
                        {n.title}
                      </p>
                      {n.body && (
                        <p className="mt-1 text-body-sm text-mist">{n.body}</p>
                      )}
                      <p className="mt-2 font-mono text-caption text-mist">
                        {formatDateTime(n.createdAt)}
                      </p>
                    </Link>
                  );
                })}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
