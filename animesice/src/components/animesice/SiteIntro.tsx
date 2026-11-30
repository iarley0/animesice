"use client";

import { useEffect } from "react";

const FUNDO = "#080C12";

function esperarCarregamentoDoSite() {
  const recursos =
    document.readyState === "complete"
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          window.addEventListener("load", () => resolve(), { once: true });
        });

  return Promise.all([recursos, document.fonts?.ready]);
}

export function SiteIntro() {
  useEffect(() => {
    if (document.documentElement.dataset.introPending !== "true") return;

    void import("@/components/animesice/intro")
      .then(({ tocarIntro }) =>
        tocarIntro({
          container: "#intro",
          fundo: FUNDO,
          esperar: esperarCarregamentoDoSite(),
          permitirPular: true,
        }),
      )
      .then(() => {
        document.documentElement.removeAttribute("data-intro-pending");
      })
      .catch(() => {
        document.documentElement.removeAttribute("data-intro-pending");
      });
  }, []);

  return null;
}
