"use client";

import Link from "@/runtime/link";
import { useEffect, useRef, useState } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { SectionLink } from "./SectionLink";
import { animateWeather } from "./weather";
import s from "./page.module.css";

const controlsFade = 0.17;

export function Portal() {
  const hero = useRef<HTMLElement>(null);
  const soundButton = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [paused, setPaused] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const track = audio.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) track.pause();
    });
    observer.observe(soundButton.current!);
    return () => observer.disconnect();
  }, []);

  useGSAP(
    () => {
      const root = hero.current!;
      const scene = root.querySelector<HTMLElement>(`.${s.scene}`)!;
      if (paused) {
        // Conclui a entrada sem deixar letras invisíveis nem reiniciar ao retomar.
        scene.getAnimations({ subtree: true }).forEach((animation) => animation.finish());
        return;
      }
      const track = audio.current!;
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const stop = animateWeather(canvas.current!, scene);
        const foreground = gsap.quickTo(`.${s.trees}`, "x", { duration: 0.9, ease: "power2.out" });
        const shrine = gsap.quickTo(`.${s.arch}`, "x", { duration: 0.8, ease: "power2.out" });
        const ridges = gsap.quickTo(`.${s.mountains}`, "x", { duration: 1, ease: "power2.out" });
        function parallax(event: PointerEvent) {
          if (event.pointerType !== "mouse") return;
          const offset = event.clientX / innerWidth - 0.5;
          foreground(-50 * offset);
          shrine(-17 * offset);
          ridges(21 * offset);
        }
        root.addEventListener("pointermove", parallax);
        return () => {
          root.removeEventListener("pointermove", parallax);
          stop?.();
        };
      });

      // A câmera só avança quando toda a abertura cabe na tela (ver .pin).
      media.add("(prefers-reduced-motion: no-preference) and (min-height: 680px)", () => {
        const shot = gsap.timeline({
          defaults: { ease: "power2.in" },
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "+=78%",
            scrub: 0.22,
            onUpdate: ({ progress }) => {
              track.volume = Math.max(0, 1 - progress / controlsFade);
              if (progress >= controlsFade) track.pause();
            },
          },
        });
        shot
          .to(`.${s.copy}, .${s.tools}`, { autoAlpha: 0, duration: controlsFade, ease: "power1.out" }, 0)
          .to(`.${s.title}`, { yPercent: -160, scale: 1.32, duration: 0.56, ease: "power1.in" }, 0)
          .to(`.${s.trees}`, { scale: 3.4, duration: 0.58 }, 0)
          .to(`.${s.gate}`, { scale: 8, duration: 0.92 }, 0)
          .to(`.${s.mountains}`, { scale: 2.15, duration: 0.88 }, 0)
          .to(`.${s.moon}`, { scale: 5.5, duration: 1 }, 0)
          .to(scene, { opacity: 0, ease: "sine.inOut", duration: 0.36 }, 0.64);

        return () => {
          track.volume = 1;
        };
      });
      return () => media.revert();
    },
    { scope: hero, dependencies: [paused], revertOnUpdate: true },
  );

  return (
    <section ref={hero} className={s.hero} data-paused={paused} aria-labelledby="titulo">
      <div className={s.pin}>
        <div className={s.scene}>
          <div className={s.sky} />
          <div className={s.moon} />
          <div className={s.mountains} />
          <h1 id="titulo" className={s.title} aria-label="AnimesIce">
            <span aria-hidden="true">
              {Array.from("AnimesIce", (letter, index) => (
                <i key={index} style={{ animationDelay: `${index * 34}ms` }}>
                  {letter}
                </i>
              ))}
              <svg className={s.stamp} viewBox="0 0 48 48" fill="currentColor">
                <path d="M3 1 45 2 47 4 46 45 42 47 3 46 1 42 2 4Z" />
                <path
                  fill="#101415"
                  d="M21 6 27 7 26 12 27 20 36 10 40 15 29 23Q33 30 43 33L38 38Q31 33 26 25L27 39 25 43 17 38 22 37Z M10 10 19 14 16 19 9 13Z M6 21 16 19 20 21Q17 32 6 36L13 24 7 26Z"
                />
              </svg>
            </span>
          </h1>
          <div className={s.gate}>
            <div className={s.lake} />
            <canvas aria-hidden="true" ref={canvas} />
            <div className={s.arch} />
          </div>
          <div className={s.trees} />
        </div>
        <div className={s.copy}>
          <p>Descubra e assista a animes dublados e legendados.</p>
          <Link href="/animes" className={s.primary}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="currentColor">
              <path d="M4 3a1.5 1.5 0 0 1 2.3-1.28l11 7a1.5 1.5 0 0 1 0 2.56l-11 7A1.5 1.5 0 0 1 4 17Z" />
            </svg>
            Explorar catálogo
          </Link>
          <Link href="/aleatorio" prefetch={false} className={s.random}>
            <svg
              aria-hidden="true"
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c1.6 0 3-1.3 4.5-3.2M14.5 9.2C16 7.3 17 6 19 6h2m-3-3 3 3-3 3" />
            </svg>
            Surpreenda-me
          </Link>
        </div>

        <div className={s.tools}>
          <SectionLink className={s.down} href="#descobrir">
            <svg
              aria-hidden="true"
              width="20"
              height="22"
              viewBox="0 0 20 22"
              stroke="currentColor"
              fill="none"
              strokeWidth="1.5"
            >
              <path d="M10 2v17m-7-7 7 7 7-7" />
            </svg>
            <span>Descobrir mais</span>
          </SectionLink>
          <div className={s.controls}>
            <audio
              src="/portal/brisa.mp3"
              ref={audio}
              loop
              preload="none"
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
            <button
              ref={soundButton}
              type="button"
              aria-pressed={playing}
              aria-label="Som ambiente"
              className={s.sound}
              onClick={() => {
                const track = audio.current!;
                if (track.paused) void track.play().catch(() => setPlaying(false));
                else track.pause();
              }}
            >
              <span>Som {playing ? "on" : "off"}</span>
              <span className={s.bars} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            </button>
            <button
              type="button"
              className={s.pause}
              aria-label={paused ? "Retomar animações" : "Pausar animações"}
              onClick={() => setPaused(!paused)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d={paused ? "M3 1v14l11-7Z" : "M3 2h3v12H3zM10 2h3v12h-3z"} />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
