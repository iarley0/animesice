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

export function useVipStatus() {
  const { user, refreshUser } = useAuth();
  const [now, setNow] = useState(0);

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
    const revalidate = () => {
      const current = Date.now();
      setNow(current);
      const vipExpired =
        Boolean(user?.vipExpiresAt) && Date.parse(user!.vipExpiresAt!) <= current;
      const supporterExpired =
        Boolean(user?.supporterVipUntil) &&
        Date.parse(user!.supporterVipUntil!) <= current;
      if (vipExpired || supporterExpired) {
        void refreshUser().catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", revalidate);
    return () => document.removeEventListener("visibilitychange", revalidate);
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
