"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { SupportIcon } from "@/components/common/SupportLink";
import { request, type DonationModalData } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useVipStatus } from "@/features/vip/useVipStatus";
import {
  DONATION_PROMPT_SESSION_KEY,
  DONATION_PROMPT_STORAGE_KEY,
  isDonationModalRouteSuppressed,
  isDonationPromptSuppressedByState,
  resolveDonationPromptCooldownMs,
  resolveDonationPromptDelayMs,
} from "./logic";

function readStorage(storage: "local" | "session", key: string): string | null {
  try {
    return storage === "local"
      ? window.localStorage.getItem(key)
      : window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: "local" | "session", key: string, value: string) {
  try {
    if (storage === "local") {
      window.localStorage.setItem(key, value);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    /* ignore storage errors (e.g. private browsing restrictions) */
  }
}

export function DonationModal() {
  const path = usePathname();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const { hasAdFree: vipActive } = useVipStatus();
  const [data, setData] = useState<DonationModalData | null>(null);
  const [open, setOpen] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const dismiss = useCallback(
    (permanent = false) => {
      setOpen(false);
      if (permanent) {
        writeStorage("local", DONATION_PROMPT_STORAGE_KEY, "dismissed");
      } else {
        const cooldownMs = resolveDonationPromptCooldownMs(
          data?.config.snoozeMinutes,
        );
        if (cooldownMs > 0) {
          writeStorage(
            "local",
            DONATION_PROMPT_STORAGE_KEY,
            String(Date.now() + cooldownMs),
          );
        }
      }
      if (userId) {
        void request("/donations/snooze", { method: "POST" }).catch(
          () => undefined,
        );
      }
    },
    [data?.config.snoozeMinutes, userId],
  );

  useEffect(() => {
    let active = true;
    let delay: ReturnType<typeof setTimeout> | undefined;
    setOpen(false);
    setData(null);

    if (loading || vipActive || isDonationModalRouteSuppressed(path)) return;
    if (isDonationPromptSuppressedByState(readStorage("local", DONATION_PROMPT_STORAGE_KEY))) {
      return;
    }
    if (readStorage("session", DONATION_PROMPT_SESSION_KEY) === "1") return;

    request<DonationModalData>("/donations/modal")
      .then((result) => {
        if (
          !active ||
          !result.config.modalEnabled ||
          result.isVip ||
          result.snooze?.isSnoozed
        ) {
          return;
        }
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        const waitMs = resolveDonationPromptDelayMs(result.config.modalDelayMs);
        delay = setTimeout(() => {
          if (!active) return;
          if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
          if (
            isDonationPromptSuppressedByState(
              readStorage("local", DONATION_PROMPT_STORAGE_KEY),
            )
          ) {
            return;
          }
          writeStorage("session", DONATION_PROMPT_SESSION_KEY, "1");
          setData(result);
          setOpen(true);
        }, waitMs);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (delay) clearTimeout(delay);
    };
  }, [path, loading, userId, vipActive]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!cardRef.current?.contains(document.activeElement)) return;
      dismiss(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, dismiss]);

  if (!open || !data) return null;
  const vipDays = data.config.vipDays ?? 0;

  return (
    <aside
      ref={cardRef}
      aria-label="Apoio opcional ao AnimeSice"
      className="fixed bottom-20 left-4 right-4 z-[60] overflow-hidden rounded-sm border border-hairline border-l-2 border-l-ice/70 bg-panel/95 p-4 text-snow shadow-2xl shadow-black/50 backdrop-blur-md motion-safe:animate-[donationCardIn_220ms_cubic-bezier(0.23,1,0.32,1)_both] sm:bottom-5 sm:left-5 sm:right-auto sm:w-[calc(100vw-2.5rem)] sm:max-w-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-mono text-caption uppercase tracking-wider text-ice">
            <SupportIcon size={13} />
            <span>Apoio opcional</span>
          </p>
          <h2 className="mt-1 break-words font-display text-lg font-semibold leading-snug text-snow">
            Curte o AnimeSice?
          </h2>
        </div>
        <button
          type="button"
          onClick={() => dismiss(false)}
          aria-label="Fechar lembrete de apoio"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-mist transition-colors hover:bg-ice/10 hover:text-snow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          <span aria-hidden="true" className="text-xl leading-none">×</span>
        </button>
      </div>

      <p className="mt-2 break-words text-body-sm leading-relaxed text-mist">
        {vipDays > 0
          ? `Se quiser ajudar a manter o site no ar, qualquer doação apoia o projeto e libera ${vipDays} dias de Apoiador VIP sem anúncios.`
          : "Se quiser ajudar a manter o site no ar, qualquer doação faz a diferença para a comunidade."}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          href="/doacoes"
          onClick={() => dismiss(false)}
          className="inline-flex min-h-11 items-center justify-center rounded-sm bg-signal px-4 font-mono text-caption font-semibold uppercase tracking-wider text-ink transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          Apoiar o projeto
        </Link>
        <button
          type="button"
          onClick={() => dismiss(false)}
          className="inline-flex min-h-11 items-center justify-center rounded-sm border border-hairline px-3 text-body-sm text-mist transition-colors hover:border-ice/50 hover:text-snow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          Agora não
        </button>
        <button
          type="button"
          onClick={() => dismiss(true)}
          className="inline-flex min-h-11 items-center px-1.5 text-caption text-mist underline transition-colors hover:text-snow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          Não mostrar mais
        </button>
      </div>

      <style>{`@keyframes donationCardIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } } @media (prefers-reduced-motion: reduce) { aside[aria-label="Apoio opcional ao AnimeSice"] { animation: none !important; } }`}</style>
    </aside>
  );
}
