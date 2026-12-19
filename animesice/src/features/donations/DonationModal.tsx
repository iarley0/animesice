"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { Modal } from "@/components/common/Modal";
import { request, type DonationModalData } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DonationTabs } from "./DonationTabs";
import { DonationFeedList, DonationLeaderboardList } from "./DonationLists";
import { isDonationModalRouteSuppressed } from "./logic";
import { useVipStatus } from "@/features/vip/useVipStatus";

interface SnoozeResponse {
  applied: boolean;
  snooze: DonationModalData["snooze"];
}

export function DonationModal() {
  const path = usePathname();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const { hasAdFree: vipActive } = useVipStatus();
  const [data, setData] = useState<DonationModalData | null>(null);
  const [open, setOpen] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [snoozing, setSnoozing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let delay: ReturnType<typeof setTimeout> | undefined;
    setOpen(false);
    setData(null);
    if (loading || vipActive || isDonationModalRouteSuppressed(path)) return;
    request<DonationModalData>("/donations/modal")
      .then((result) => {
        if (!active || !result.config.modalEnabled || result.isVip || result.snooze.isSnoozed) return;
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        setData(result);
        setRemainingSeconds(Math.max(0, result.config.modalCloseSeconds ?? 8));
        delay = setTimeout(() => setOpen(true), result.config.modalDelayMs ?? 1500);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (delay) clearTimeout(delay);
    };
  }, [path, loading, userId, vipActive]);

  useEffect(() => {
    if (!open || remainingSeconds === 0) return;
    const timer = setInterval(() => {
      setRemainingSeconds((seconds) => {
        const next = Math.max(0, seconds - 1);
        if (next === 0) clearInterval(timer);
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [open, remainingSeconds]);

  async function snooze() {
    if (snoozing || !data) return;
    setSnoozing(true);
    setError("");
    try {
      const result = await request<SnoozeResponse>("/donations/snooze", { method: "POST" });
      setData((current) => current ? { ...current, snooze: result.snooze } : current);
      if (result.applied) setOpen(false);
    } catch {
      setError("Não foi possível ocultar o lembrete. Tente novamente.");
    } finally {
      setSnoozing(false);
    }
  }

  if (!data) return null;
  const canClose = remainingSeconds <= 0;
  const tabs = [
    { label: "Top do dia", content: <DonationLeaderboardList entries={data.topDay} variant="compact" /> },
    { label: "Top mensal", content: <DonationLeaderboardList entries={data.topMonth} variant="compact" /> },
    { label: "Últimas doações", content: <DonationFeedList entries={data.latest.slice(0, 5)} /> },
  ];

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="AnimeSice · comunidade" canClose={canClose} hideDefaultFooter>
      <h2 className="mt-2 break-words font-display text-3xl">Ajude a manter novas histórias por perto</h2>
      <p className="mt-2 text-sm text-mist">Seu apoio mantém o projeto no ar e concede {data.config.vipDays} dias de Apoiador VIP, sem anúncios.</p>
      <DonationTabs label="Ranking e doações" tabs={tabs} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
        <button className="min-h-11 px-2 text-sm text-mist underline disabled:opacity-50" disabled={snoozing || data.snooze.remaining <= 0} onClick={() => void snooze()}>
          {data.snooze.remaining > 0 ? `Ocultar por ${data.config.snoozeMinutes} min · ${data.snooze.remaining}x restante(s)` : "Limite diário atingido"}
        </button>
        <Link href="/doacoes" onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center bg-signal px-4 font-mono uppercase text-ink">Fazer doação</Link>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-signal">{error}</p>}
      <Link href="/doacoes" onClick={() => setOpen(false)} className="mt-3 inline-flex min-h-11 items-center text-sm text-ice underline">Ver todas as doações</Link>
      {!canClose && <p className="mt-2 text-xs text-mist" aria-live="polite">Fechar disponível em {remainingSeconds}s</p>}
      {canClose && <button className="ml-3 min-h-11 px-4 underline" onClick={() => setOpen(false)}>Fechar</button>}
    </Modal>
  );
}
