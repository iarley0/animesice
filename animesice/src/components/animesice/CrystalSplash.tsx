"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CrystalMotion } from "@/components/animesice/CrystalMotion";

/** Só roda uma vez por sessão (guardrail da identidade: abertura de
 *  conteúdo nunca repete dentro da mesma sessão). */
const SESSION_KEY = "animesice:splash-seen";
/** Duração do ciclo do vídeo do cristal (crystal_animation_clean.webm = 3.6s).
 *  O splash só sai quando a animação completa um ciclo — qualquer toque/tecla
 *  antes disso pula direto (ver dismiss abaixo). */
const REVEAL_MS = 3600;
const LEAVE_MS = 250;

/**
 * Abertura da marca no primeiro acesso da sessão: o cristal nasce fora de
 * foco, o glow acende — o gesto assinatura.
 * Guardrails do artefato: dispensável a qualquer toque/tecla (nunca
 * bloqueia navegação), e não roda de novo na mesma sessão.
 *
 * O mecanismo de dismiss é instalado SEMPRE, independente do storage: com
 * o StrictMode o effect roda 2x em dev e a 1ª rodada já grava o flag de
 * sessão — se a montagem de timers/listeners dependesse do `seen`, a 2ª
 * rodada pularia e a overlay ficaria presa cobrindo o site, travando os
 * cliques até um reload. Uma trava a mais força o desmonte mesmo que o
 * estado de fase se percam numa re-renderização ou em que a interação
 * nunca aconteça (primeira visita em mobile não interage).
 */
export function CrystalSplash() {
  const pathname = usePathname();
  // Começa "gone" para nunca flashar a abertura em quem já a viu na sessão
  // (o SSR não conhece sessionStorage); a exibição só acontece pós-hidratação.
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">("gone");
  const dismissed = useRef(false);

  useEffect(() => {
    if (pathname === "/" || dismissed.current) {
      dismissed.current = true;
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        /* storage indisponível: segue sem exibir a abertura */
      }
      setPhase("gone");
      return;
    }

    let seen = false;
    try {
      seen = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      /* storage indisponível: mostra a abertura mesmo assim */
    }
    if (!seen) {
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        /* sem storage: segue mostrando */
      }
      setPhase("show");
    }

    const timers: number[] = [];
    const dismiss = () => {
      if (dismissed.current) return;
      dismissed.current = true;
      timers.forEach((t) => window.clearTimeout(t));
      timers.length = 0;
      setPhase("leaving");
      timers.push(window.setTimeout(() => setPhase("gone"), LEAVE_MS));
    };

    // Auto-exibida mesmo sem interação + trava de segurança que desmonta a
    // overlay de qualquer jeito (cobre perda de estado em re-renderização).
    timers.push(window.setTimeout(dismiss, REVEAL_MS));
    timers.push(
      window.setTimeout(() => {
        dismissed.current = true;
        setPhase("gone");
      }, REVEAL_MS + LEAVE_MS),
    );
    window.addEventListener("keydown", dismiss);
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("touchstart", dismiss, { passive: true });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("touchstart", dismiss);
    };
  }, [pathname]);

  if (phase === "gone") return null;

  return (
    <div
      className={`crystal-splash pointer-events-none fixed inset-0 z-[100] flex flex-col items-center justify-center bg-motion-void ${
        phase === "leaving" ? "is-leaving" : ""
      }`}
      aria-hidden="true"
    >
      <CrystalMotion mode="reveal" size={240} />
    </div>
  );
}

export default CrystalSplash;
