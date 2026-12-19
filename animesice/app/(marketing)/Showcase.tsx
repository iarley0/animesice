"use client";

import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import Link from "@/runtime/link";
import { type CSSProperties, useRef, useState } from "react";
import s from "./page.module.css";

type Feature = { title: string; slug: string; src: string; desktopSrc?: string };

export function Showcase({ picks }: { picks: Feature[] }) {
  const touch = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState(picks[0].slug);
  const [missing, setMissing] = useState<string[]>([]);
  const shows = picks.filter((pick) => !missing.includes(pick.slug));
  const count = shows.length;
  if (!count) return null;
  const index = Math.max(
    0,
    shows.findIndex((pick) => pick.slug === active),
  );
  const current = shows[index];
  const step = (delta: number) => setActive(shows[(index + delta + count) % count].slug);

  return (
    <div
      className={s.showcase}
      role="group"
      aria-label="Animes em alta"
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}
    >
      <div
        className={s.rack}
        onTouchStart={(event) => {
          const point = event.touches[0];
          touch.current = { x: point.clientX, y: point.clientY };
        }}
        onTouchEnd={(event) => {
          const point = event.changedTouches[0];
          const distance = touch.current.x - point.clientX;
          if (Math.abs(distance) > Math.max(45, Math.abs(touch.current.y - point.clientY)))
            step(Math.sign(distance));
        }}
      >
        {shows.map(({ title, slug, src, desktopSrc }, i) => {
          // A distância circular mantém a última capa à esquerda da primeira.
          const offset = ((i - index + count + Math.floor(count / 2)) % count) - Math.floor(count / 2);
          const depth = Math.abs(offset);
          return (
            <div
              className={s.sleeve}
              key={slug}
              style={{ zIndex: 9 - depth, "--slot": offset } as CSSProperties}
              inert={depth > 3}
            >
              <div
                className={s.poster}
                style={{
                  transform: `translate(${offset * 86}%, ${depth * depth * 2.8}%) rotate(${offset * 6}deg) scale(${1 - depth * 0.087})`,
                  opacity: depth > 3 ? 0 : 1,
                }}
              >
                <AdaptiveImage
                  src={src}
                  desktopSrc={desktopSrc}
                  width={320}
                  height={460}
                  sizes="(max-width: 760px) 52vw, (max-width: 1680px) 20vw, 364px"
                  alt=""
                  draggable={false}
                  onError={() => setMissing((previous) => [...previous, slug])}
                />
                {offset === 0 ? (
                  <Link href={`/animes/${slug}`} prefetch={false} aria-label={title} tabIndex={-1} />
                ) : (
                  <button
                    type="button"
                    aria-label={`Selecionar ${title}`}
                    onClick={() => setActive(slug)}
                    tabIndex={-1}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className={s.selector}>
        <button type="button" aria-label="Anime anterior" onClick={() => step(-1)} disabled={count === 1}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 12H3m8 8-8-8 8-8" />
          </svg>
        </button>
        <div aria-live="polite" aria-atomic="true">
          <p>
            Em alta &nbsp; / &nbsp; {String(index + 1).padStart(2, "0")} de {count}
          </p>
          <Link href={`/animes/${current.slug}`} prefetch={false}>
            <span key={current.slug}>
              {current.title} <span aria-hidden="true">↗</span>
            </span>
          </Link>
        </div>
        <button type="button" aria-label="Próximo anime" onClick={() => step(1)} disabled={count === 1}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 12h18m-8 8 8-8-8-8" />
          </svg>
        </button>
      </div>
    </div>
  );
}
