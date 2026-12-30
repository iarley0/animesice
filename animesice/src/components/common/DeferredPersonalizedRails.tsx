"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";

type Rail = ComponentType;

/**
 * Conteúdo personalizado abaixo da dobra: baixa API e efeitos ao aproximar.
 * ContinueWatchingRail é renderizado diretamente após o Hero na Home para
 * não ficar escondido atrás do IntersectionObserver.
 */
export function DeferredPersonalizedRails() {
  const sentinel = useRef<HTMLDivElement>(null);
  const [rails, setRails] = useState<{ Reading: Rail; Recommendations: Rail } | null>(null);

  useEffect(() => {
    const element = sentinel.current;
    if (!element) return;
    let cancelled = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      Promise.all([
        import("./RecommendationsRail"),
        import("@/features/manga/ContinueReadingRail"),
      ]).then(
        ([recommendationsModule, readingModule]) => {
          if (!cancelled) {
            setRails({
              Recommendations: recommendationsModule.RecommendationsRail,
              Reading: readingModule.ContinueReadingRail,
            });
          }
        },
      );
    }, { rootMargin: "400px" });
    observer.observe(element);
    return () => { cancelled = true; observer.disconnect(); };
  }, []);

  if (rails) return <><rails.Recommendations /><rails.Reading /></>;
  return <div ref={sentinel} className="h-px" aria-hidden="true" />;
}
