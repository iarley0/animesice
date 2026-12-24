"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { useAuth } from "@/lib/auth-context";
import { NotificationCategoryIcon } from "@/components/common/NotificationCategoryIcon";
import { notificationCategoryMeta } from "@/lib/notification-categories";
import type { NotificationItem } from "@/types";

const loadApi = () => import("@/lib/api").then((module) => module.api);

const POLL_INTERVAL = 30000;

export function NotificationBell() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState(false);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();

  const fetchNotifications = useCallback((signal?: AbortSignal) => {
    loadApi().then((api) => api.listNotifications(1, 5, false, signal))
      .then((data) => {
        setNotifications(data.data ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // silent
      });
  }, []);

  useEffect(() => {
    if (!user) return;

    const ac = new AbortController();
    fetchNotifications(ac.signal);

    const interval = setInterval(() => {
      fetchNotifications(ac.signal);
    }, POLL_INTERVAL);

    return () => {
      clearInterval(interval);
      ac.abort();
    };
  }, [user, fetchNotifications]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function markRead(id: string) {
    try {
      const api = await loadApi();
      await api.markNotificationRead(id);
      setUnreadCount((prev) => Math.max(0, prev - 1));
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
    } catch {
      // silent
    }
  }

  async function markAllRead() {
    setMarking(true);
    setMarkError(false);
    try {
      const api = await loadApi();
      await api.markAllNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      setMarkError(true);
    } finally {
      setMarking(false);
    }
  }

  if (!user) return null;

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="btn-icon relative border-transparent bg-transparent text-mist"
        aria-label="Notificações"
      >
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M4 15h12M5.5 15V9a4.5 4.5 0 1 1 9 0v6M8.5 17.5a1.5 1.5 0 0 0 3 0"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center bg-ice px-1 font-mono text-label font-bold text-ink tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-80 max-w-[calc(100vw-2rem)] border border-hairline bg-ink shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-hairline px-3 py-2">
            <span className="font-display text-body-sm font-semibold text-ice">
              Notificações
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={marking}
                aria-busy={marking}
                className="btn-ghost px-2 text-caption"
              >
                {marking ? "Marcando…" : "Marcar todas como lidas"}
              </button>
            )}
          </div>
          {markError && <p role="alert" className="p-3 text-body-sm text-signal">Erro ao marcar notificações.</p>}
          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-3 py-4 text-body-sm text-mist">Sem notificações.</p>
            ) : (
              notifications.map((n) => {
                const categoryMeta = notificationCategoryMeta(n.adminCategory);
                return (
                <Link
                  key={n.id}
                  href={(() => {
                    const candidate = n.targetUrl ?? n.deepLink ?? n.linkUrl ?? "";
                    return /^\/(?!\/)[^\s\\]*$/.test(candidate) ? candidate : "/notificacoes";
                  })()}
                  onClick={() => {
                    if (!n.read) void markRead(n.id);
                    setOpen(false);
                  }}
                  className={`block border-b border-hairline px-3 py-2 transition-colors hover:bg-hairline/50 ${
                    !n.read ? "bg-ice/5" : ""
                  }`}
                >
                  <p className="flex items-center gap-1.5 font-sans text-body-sm font-medium text-ice">
                    {categoryMeta && n.adminCategory && (
                      <>
                        <NotificationCategoryIcon
                          category={n.adminCategory}
                          className={`h-3.5 w-3.5 shrink-0 ${categoryMeta.iconClass}`}
                        />
                        <span className="sr-only">{categoryMeta.label}: </span>
                      </>
                    )}
                    {n.title}
                  </p>
                  {n.body && (
                    <p className="mt-0.5 text-caption text-mist">{n.body}</p>
                  )}
                  <p className="mt-0.5 font-mono text-caption text-mist">
                    {new Date(n.createdAt).toLocaleDateString("pt-BR")}
                  </p>
                </Link>
                );
              })
            )}
          </div>
          <Link
            href="/notificacoes"
            className="flex min-h-11 items-center justify-center border-t border-hairline px-3 py-2 text-center font-mono text-caption text-mist hover:text-ice"
          >
            Ver todas
          </Link>
        </div>
      )}
    </div>
  );
}
