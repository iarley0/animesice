"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { isUserSupporterVip } from "./logic";

const MAX_TIMEOUT = 2_147_483_647;

export function useSupporterVip() {
  const { user, refreshUser } = useAuth();
  const [now, setNow] = useState(0);
  const vipActive = isUserSupporterVip(user, now);

  useEffect(() => {
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const until = user?.supporterVipUntil ? Date.parse(user.supporterVipUntil) : NaN;
    if (!Number.isFinite(until) || until <= Date.now()) return;
    let timerId: number;
    const schedule = () => {
      const remaining = until - Date.now();
      if (remaining <= 0) {
        setNow(Date.now());
        void refreshUser().catch(() => undefined);
        return;
      }
      timerId = window.setTimeout(schedule, Math.min(remaining, MAX_TIMEOUT));
    };
    schedule();
    return () => clearTimeout(timerId);
  }, [user?.id, user?.supporterVipUntil, refreshUser]);

  useEffect(() => {
    const revalidate = () => {
      setNow(Date.now());
      if (user?.supporterVipUntil && Date.parse(user.supporterVipUntil) <= Date.now()) {
        void refreshUser().catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", revalidate);
    return () => document.removeEventListener("visibilitychange", revalidate);
  }, [user?.id, user?.supporterVipUntil, refreshUser]);

  return { vipActive };
}
