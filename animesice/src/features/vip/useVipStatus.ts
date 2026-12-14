"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import {
  getRemainingVipDays,
  isUserAdFree,
  isUserPaidVip,
  isUserSupporterVipOnly,
} from "./logic";

const MAX_TIMEOUT = 2_147_483_647;
// Throttle do refresh em foco/visibilidade: no máx. 1 /user/me a cada 30s
// por sessão (inclui falhas), p/ não martelar a API ao alternar de aba.
// Compartilhado entre instâncias: useVipStatus() roda em paralelo nos
// modais do layout e no AdSlot, então um ref por instância dispararia
// vários refreshUser() no mesmo retorno de foco/visibilidade.
const REFRESH_THROTTLE_MS = 30_000;
let lastFocusRefreshAt = 0;
let lastFocusRefreshUserId: string | null = null;

export function useVipStatus() {
  const { user, refreshUser } = useAuth();
  const [now, setNow] = useState(0);

  // Troca de usuário logado zera o throttle compartilhado (logout/login na
  // mesma sessão SPA pode refrescar já); instância nova do mesmo usuário
  // montando depois não zera — o dono do timestamp continua o mesmo id.
  useEffect(() => {
    const userId = user?.id ?? null;
    if (lastFocusRefreshUserId !== userId) {
      lastFocusRefreshUserId = userId;
      lastFocusRefreshAt = 0;
    }
  }, [user?.id]);

  useEffect(() => {
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const expiries = [user?.vipExpiresAt, user?.supporterVipUntil]
      .map((value) => (value ? Date.parse(value) : NaN))
      .filter((ts) => Number.isFinite(ts) && ts > Date.now());

    if (!expiries.length) return;
    const nextExpiry = Math.min(...expiries);

    let timerId: number;
    const schedule = () => {
      const remaining = nextExpiry - Date.now();
      if (remaining <= 0) {
        setNow(Date.now());
        void refreshUser().catch(() => undefined);
        return;
      }
      timerId = window.setTimeout(schedule, Math.min(remaining, MAX_TIMEOUT));
    };
    schedule();
    return () => clearTimeout(timerId);
  }, [user?.id, user?.vipExpiresAt, user?.supporterVipUntil, refreshUser]);

  useEffect(() => {
    // Ao voltar à aba (visível/foco), refresca o /user/me se logado —
    // cobre VIP concedido/removido em outra sessão sem precisar de F5 e
    // mantém o cookie `animesice_adfree` em dia via backend. O timestamp é
    // marcado antes da chamada, então falhas também entram no throttle;
    // como é módulo/compartilhado, só a 1ª instância chama refreshUser().
    const refreshThrottled = () => {
      if (!user) return;
      if (lastFocusRefreshUserId !== user.id) {
        lastFocusRefreshUserId = user.id;
        lastFocusRefreshAt = 0;
      }
      const current = Date.now();
      if (current - lastFocusRefreshAt < REFRESH_THROTTLE_MS) return;
      lastFocusRefreshAt = current;
      void refreshUser().catch(() => undefined);
    };
    const revalidate = () => {
      setNow(Date.now());
      if (document.visibilityState === "visible") refreshThrottled();
    };
    const onFocus = () => {
      setNow(Date.now());
      refreshThrottled();
    };
    document.addEventListener("visibilitychange", revalidate);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", revalidate);
      window.removeEventListener("focus", onFocus);
    };
  }, [user, refreshUser]);

  const effectiveNow = now || 0;
  const isVip = isUserPaidVip(user, effectiveNow);
  const isSupporterVip = isUserSupporterVipOnly(user, effectiveNow);
  const hasAdFree = isUserAdFree(user, effectiveNow);
  const remainingVipDays = getRemainingVipDays(user, effectiveNow);

  return {
    isVip,
    isSupporterVip,
    hasAdFree,
    vipTier: isVip ? (user?.vipTier ?? "BASIC") : null,
    vipExpiresAt: user?.vipExpiresAt ?? null,
    vipMonths: user?.vipMonths ?? 0,
    remainingVipDays,
  };
}
