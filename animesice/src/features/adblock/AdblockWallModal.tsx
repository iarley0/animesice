"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { Modal } from "@/components/common/Modal";
import { request, type AdblockPublicConfig } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBrlCents, isAdblockRouteSuppressed } from "@/features/vip/logic";
import { useVipStatus } from "@/features/vip/useVipStatus";
import { detectAdblock } from "./detectAdblock";

const ADBLOCK_SNOOZE_KEY = "animesice_adblock_snooze_until";

function isSnoozedLocally(): boolean {
  try {
    const raw = window.localStorage.getItem(ADBLOCK_SNOOZE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function saveSnoozeLocally(minutes: number) {
  try {
    const until = Date.now() + Math.max(1, minutes) * 60_000;
    window.localStorage.setItem(ADBLOCK_SNOOZE_KEY, String(until));
  } catch {
    /* ignore storage errors */
  }
}

export function AdblockWallModal() {
  const pathname = usePathname();
  const { loading } = useAuth();
  const { hasAdFree } = useVipStatus();
  const [config, setConfig] = useState<AdblockPublicConfig | null>(null);
  const [open, setOpen] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const cachedConfigRef = useRef<AdblockPublicConfig | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setOpen(false);

    if (loading || hasAdFree || isAdblockRouteSuppressed(pathname)) {
      return;
    }

    const run = async () => {
      let cfg = cachedConfigRef.current;
      if (!cfg) {
        try {
          cfg = await request<AdblockPublicConfig>("/vip/adblock-config");
          cachedConfigRef.current = cfg;
        } catch {
          return;
        }
      }
      if (!active || cfg.mode === "off") return;
      if (cfg.mode === "soft" && isSnoozedLocally()) return;

      timer = setTimeout(() => {
        if (!active) return;
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        void detectAdblock().then((detected) => {
          if (!active || !detected || !cfg) return;
          if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
          setConfig(cfg);
          setRemainingSeconds(
            cfg.mode === "soft" ? Math.max(0, cfg.countdownSeconds ?? 8) : 0,
          );
          setOpen(true);
        });
      }, 900);
    };

    void run();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [pathname, loading, hasAdFree]);

  useEffect(() => {
    if (!open || config?.mode !== "soft" || remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === 0) window.clearInterval(timer);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, config?.mode, remainingSeconds]);

  function dismissSoft() {
    if (config?.mode !== "soft" || remainingSeconds > 0) return;
    saveSnoozeLocally(config.snoozeMinutes ?? 30);
    setOpen(false);
  }

  if (!config) return null;
  const isSoft = config.mode === "soft";
  const canClose = isSoft && remainingSeconds <= 0;

  return (
    <Modal
      open={open}
      onClose={dismissSoft}
      title="AnimeSice · Apoio ao projeto"
      canClose={canClose}
      hideDefaultFooter
    >
      <h2 className="mt-1 break-words font-display text-2xl text-snow sm:text-3xl">
        Bloqueador de anúncios detectado
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-mist">
        O AnimeSice é mantido por uma equipe pequena e apaixonada. Os anúncios
        são nossa principal fonte de renda para pagar servidores, domínio e
        manter tudo funcionando. Sem eles, não conseguimos continuar.
      </p>
      <p className="mt-3 text-sm font-medium text-snow">
        Por favor, desative o bloqueador de anúncios e recarregue a página.
      </p>

      <div className="mt-4 border border-ice/40 bg-ice/10 p-4">
        <p className="font-mono text-xs uppercase tracking-wider text-ice">
          Ou navegue sem anúncios
        </p>
        <p className="mt-1.5 text-sm text-snow">
          Com o <strong className="text-ice">VIP Básico</strong> por apenas{" "}
          <strong className="text-ice">
            {formatBrlCents(config.basicMonthlyPriceCents)}/mês
          </strong>{" "}
          você remove todos os anúncios, ganha badge exclusivo e cargo no
          Discord.
        </p>
      </div>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <Link
          href="/vip"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-11 items-center justify-center bg-ice px-5 font-mono text-xs font-semibold uppercase tracking-wider text-ink transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          Assinar VIP sem anúncios
        </Link>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-11 items-center justify-center border border-mist/40 px-4 font-mono text-xs uppercase tracking-wider text-snow transition-colors hover:border-ice hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          Já desativei, recarregar
        </button>
      </div>

      {isSoft && (
        <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
          <p className="text-xs text-mist" aria-live="polite">
            {remainingSeconds > 0
              ? `Continuar mesmo assim disponível em ${remainingSeconds}s`
              : "Você pode continuar com o bloqueador ativado."}
          </p>
          <button
            type="button"
            disabled={!canClose}
            onClick={dismissSoft}
            className="min-h-11 px-2 text-sm text-mist underline hover:text-snow disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continuar mesmo assim
          </button>
        </div>
      )}
    </Modal>
  );
}
