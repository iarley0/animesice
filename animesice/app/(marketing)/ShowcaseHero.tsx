"use client";

import { useEffect, useRef, useState } from "react";
import { mountShowcaseScene, type ShowcaseScene } from "./showcaseScene";

const CHAPTERS = [
  { name: "AnimesIce", line: "Histórias em cada cristal" },
  { name: "Assistir", line: "Episódios no seu ritmo" },
  { name: "Colecionar", line: "Cartas de comum a mítica" },
  { name: "Compartilhar", line: "A conversa depois dos créditos" },
];
const SEEN = "animesice:abertura";

type Intro = "pending" | "playing" | "done";

export function ShowcaseHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ShowcaseScene | null>(null);
  const pausedRef = useRef(false);
  const skipRequested = useRef(false);
  const skipRef = useRef<() => void>(() => {});
  const [intro, setIntro] = useState<Intro>("pending");
  const [live, setLive] = useState(false);
  const [animated, setAnimated] = useState(false);
  const [paused, setPaused] = useState(false);
  const [chapter, setChapter] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let abort: AbortController | null = null;
    let safety = 0;
    let opening = false;

    const reveal = () => {
      opening = false;
      window.clearTimeout(safety);
      setIntro("done");
    };
    const skip = () => {
      if (!opening) return;
      if (sceneRef.current) sceneRef.current.skip();
      else skipRequested.current = true;
      reveal();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && skip();
    const stop = () => {
      opening = false;
      window.clearTimeout(safety);
      abort?.abort();
      abort = null;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    const start = async () => {
      stop();
      setLive(false);
      skipRequested.current = false;
      const current = (abort = new AbortController());
      const animate = !motion.matches;
      let seen = false;
      try {
        seen = sessionStorage.getItem(SEEN) === "1";
      } catch {}
      const playIntro = animate && !seen && window.scrollY < 80;
      opening = playIntro;
      if (!playIntro) {
        reveal();
      }
      safety = window.setTimeout(() => {
        current.abort();
        reveal();
      }, 3200);

      try {
        const scene = await mountShowcaseScene(canvas, {
          animate,
          playIntro,
          signal: current.signal,
          onLive: setLive,
          onChapter: setChapter,
          onReveal: () => {
            reveal();
            try {
              sessionStorage.setItem(SEEN, "1");
            } catch {}
          },
        });
        if (!scene) return;
        window.clearTimeout(safety);
        sceneRef.current = scene;
        scene.setPaused(pausedRef.current);
        setAnimated(animate);
        if (playIntro) {
          try {
            sessionStorage.setItem(SEEN, "1");
          } catch {}
        }
        if (skipRequested.current) scene.skip();
        if (playIntro) setIntro((now) => (now === "pending" ? "playing" : now));
      } catch (error) {
        console.warn("Abertura desativada:", error);
        setLive(false);
        reveal();
      }
    };

    skipRef.current = skip;
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    window.addEventListener("scroll", skip, { passive: true });
    start();
    motion.addEventListener("change", start);
    return () => {
      motion.removeEventListener("change", start);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchmove", skip);
      window.removeEventListener("scroll", skip);
      skipRef.current = () => {};
      stop();
    };
  }, []);
  const toggle = () => {
    const next = !paused;
    pausedRef.current = next;
    setPaused(next);
    if (intro === "playing") skipRef.current();
    sceneRef.current?.setPaused(next);
  };

  return (
    <div className="landing-stage" data-intro={intro} data-live={live}>
      <canvas ref={canvasRef} className="landing-stage__canvas" aria-hidden="true" />
      {intro === "playing" && (
        <button type="button" className="landing-stage__skip" onClick={() => skipRef.current()}>
          Pular abertura
        </button>
      )}
      {live && intro === "done" && (
        <div className="landing-chapters">
          <p className="landing-chapters__line" key={chapter}>
            {CHAPTERS[chapter].line}
          </p>
          <div className="landing-chapters__row" role="group" aria-label="Capítulos da abertura">
            {CHAPTERS.map((item, index) => (
              <button
                type="button"
                key={item.name}
                aria-pressed={chapter === index}
                data-running={chapter === index && animated && !paused}
                onClick={() => {
                  setChapter(index);
                  sceneRef.current?.goTo(index);
                }}
              >
                {item.name}
              </button>
            ))}
            {animated && (
              <button
                type="button"
                className="landing-chapters__toggle"
                onClick={toggle}
                aria-label={paused ? "Retomar animação" : "Pausar animação"}
              >
                <span aria-hidden="true" data-icon={paused ? "play" : "pause"} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
