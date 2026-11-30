"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import art from "./art/aeliana-hero.webp";
import { mountAelianaScene, type AelianaScene } from "./aelianaScene";

export function AelianaHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const sceneRef = useRef<AelianaScene | null>(null);
  const pausedRef = useRef(false);
  const [live, setLive] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const image = imageRef.current;
    if (!canvas || !image) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData;
    let abort: AbortController | null = null;

    const stop = () => {
      abort?.abort();
      abort = null;
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setLive(false);
    };

    const start = async () => {
      stop();
      // Sem animação: a imagem estática continua visível.
      if (motion.matches || saveData) return;
      const current = (abort = new AbortController());
      try {
        const scene = await mountAelianaScene(canvas, image, current.signal, setLive);
        if (!scene) return;
        sceneRef.current = scene;
        scene.setPaused(pausedRef.current);
      } catch (error) {
        // WebGL indisponível ou falha de carregamento: fica a imagem.
        console.warn("Animação da Aeliana desativada:", error);
      }
    };

    start();
    motion.addEventListener("change", start);
    return () => {
      motion.removeEventListener("change", start);
      stop();
    };
  }, []);

  const toggle = () => {
    const next = !paused;
    pausedRef.current = next;
    setPaused(next);
    sceneRef.current?.setPaused(next);
  };

  return (
    <div className="landing-stage" data-live={live}>
      <div className="landing-character">
        <Image
          ref={imageRef}
          src={art}
          width={art.width}
          height={art.height}
          alt="Aeliana, personagem do AnimesIce: elfa de cabelos azul-claros e vestido azul-marinho com cristais de gelo"
          fetchPriority="high"
        />
      </div>
      <canvas ref={canvasRef} className="landing-stage__canvas" aria-hidden="true" />
      {live && (
        <button
          type="button"
          className="landing-stage__toggle"
          onClick={toggle}
          aria-label={paused ? "Retomar animação" : "Pausar animação"}
        >
          <span aria-hidden="true" data-icon={paused ? "play" : "pause"} />
        </button>
      )}
    </div>
  );
}
