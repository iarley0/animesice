"use client";

import Link from "@/runtime/link";
import * as m from "motion/react-m";
import { isOnAir } from "@/lib/status";
import type { Anime } from "@/types";

interface HeroUIProps {
  anime: Anime;
  label: string;
  isMobile: boolean;
  bloodWar?: boolean;
}

/**
 * RevealLabel — o rótulo mono do hero com entrada letra-a-letra (stagger
 * curto, "sintonia de canal"). Substitui o ShinyText de brilho periódico:
 * o label faz parte da marca (ident EPG), não do kit de efeitos.
 */
function RevealLabel({ text }: { text: string }) {
  return (
    <m.span
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.045, delayChildren: 0.2 } } }}
      className="inline-block"
    >
      <span className="sr-only motion-reduce:not-sr-only">{text}</span>
      {text.split("").map((ch, i) => (
        <m.span
          key={i}
          aria-hidden="true"
          variants={{
            hidden: { opacity: 0, y: 8, filter: "blur(4px)" },
            visible: {
              opacity: 1,
              y: 0,
              filter: "blur(0px)",
              transition: { ease: [0.16, 1, 0.3, 1], duration: 0.45 },
            },
          }}
          className="inline-block whitespace-pre motion-reduce:hidden"
        >
          {ch}
        </m.span>
      ))}
    </m.span>
  );
}

export function HeroUI({ anime, label, isMobile, bloodWar = false }: HeroUIProps) {
  const onAir = isOnAir(anime.status);

  return (
    <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-6 lg:p-8">
      {/* Left-side legibility gradient (desktop/tablet) */}
      <div
        className="absolute inset-0 sm:block"
        style={{
          background: isMobile
            ? "linear-gradient(180deg, transparent 30%, rgba(7,11,18,0.92) 100%)"
            : "linear-gradient(90deg, rgba(7,11,18,0.92) 0%, rgba(7,11,18,0.65) 35%, rgba(7,11,18,0.15) 70%, transparent 100%)",
        }}
        aria-hidden="true"
      />
      {/* Bottom anchor gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, transparent 50%, rgba(7,11,18,0.85) 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10">
        {/* Label */}
        <span className={`mb-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-caption font-medium uppercase tracking-wider ${bloodWar ? "text-blood" : "text-ice"} sm:mb-3`}>
          <span className={`h-1 w-1 ${bloodWar ? "bg-blood" : "bg-ice"}`} aria-hidden="true" />
          <RevealLabel text={bloodWar ? "Guerra Sangrenta" : label} />
          {onAir && (
            <span className="inline-flex items-center gap-1.5 text-signal">
              <span className="h-1 w-1 animate-blink bg-signal" aria-hidden="true" />
              No ar
            </span>
          )}
        </span>

        {/* Title */}
        <h2
          id="hero-title"
          className="max-w-xl text-balance font-display text-3xl font-bold leading-tight tracking-tight text-snow sm:text-4xl lg:text-5xl"
        >
          {anime.title}
        </h2>

        {/* Synopsis — sempre no SSR (SEO/desktop); o CSS `hidden sm:block`
            cuida da visibilidade no mobile, sem depender do estado cliente. */}
        {anime.synopsis && (
          <p className="mt-2 hidden max-w-xl text-body-sm text-mist md:line-clamp-2">
            {anime.synopsis}
          </p>
        )}

        {/* Meta */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mt-4">
          {anime.rating != null && anime.rating > 0 && (
            <span className={`font-mono text-caption font-medium tabular-nums ${bloodWar ? "text-blood" : "text-ice"}`}>
              {anime.rating.toFixed(2)}
            </span>
          )}
          {anime.year != null && (
            <span className="font-mono text-caption uppercase tracking-wider text-mist">
              {anime.year}
            </span>
          )}
          {anime.format && (
            <span className="hidden font-mono text-caption uppercase tracking-wider text-mist sm:inline">
              {anime.format}
            </span>
          )}
          <span className="font-mono text-caption uppercase tracking-wider text-mist">
            {anime.audio === "DUBLADO" ? "Dublado" : "Legendado"}
          </span>
        </div>

        {/* A listagem do hero não carrega histórico nem episódios. Mantemos
            uma única ação honesta para não prometer reprodução imediata sem
            saber qual episódio é o correto para a pessoa. */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href={`/animes/${anime.slug}`}
            className={`${bloodWar ? "btn-blood" : "btn-ice"} flex-1 sm:flex-initial`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
            Ver anime
          </Link>
        </div>
      </div>
    </div>
  );
}
