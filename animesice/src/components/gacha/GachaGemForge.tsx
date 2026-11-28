"use client";

import { useEffect, useRef } from "react";
import type { GachaFoil } from "@/types";

type GemForgeType = "gold" | "ink" | "holo" | "prisma";

const GEM_FORGE_TYPES: Record<GachaFoil, GemForgeType> = {
  GOLD: "gold",
  INK: "ink",
  HOLO: "holo",
  PRISM: "prisma",
};

export function GachaGemForge({
  foil,
  label,
  image,
  fragments,
  from,
  onComplete,
}: {
  foil: GachaFoil;
  label: string;
  image: string;
  fragments: number;
  from: HTMLElement | null;
  onComplete: (played: boolean) => void;
}) {
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let cancelled = false;
    let forge: { play: (type: GemForgeType, options: { fragments: number; from?: HTMLElement; title: string }) => Promise<{ played: boolean }>; dispose: () => void } | undefined;
    const type = GEM_FORGE_TYPES[foil];

    import("../../../forja/gem-forge.js")
      .then(async ({ GemForge }) => {
        if (cancelled) return;
        const instance = new GemForge({ images: { [type]: image } });
        forge = instance;
        const result = await instance.play(type, {
          fragments,
          from: from ?? undefined,
          title: label.toLocaleUpperCase("pt-BR"),
        });
        if (!cancelled) onCompleteRef.current(result.played);
      })
      .catch(() => {
        if (!cancelled) onCompleteRef.current(false);
      });

    return () => {
      cancelled = true;
      forge?.dispose();
    };
  }, [foil, fragments, from, image, label]);

  return null;
}
