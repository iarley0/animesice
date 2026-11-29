"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useState } from "react";
import { HoloTilt } from "@/components/core/HoloTilt";
import { FOIL_ART, FoilArt } from "@/components/gacha/GachaCard";
import { FOIL_FRAGMENTS } from "@/lib/gacha-inventory";
import { useFinePointer } from "@/lib/use-fine-pointer";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import type { GachaFoil } from "@/types";

const FoilReflection = dynamic(() => import("./FoilReflection"), {
  ssr: false,
});

export function CollectionPreview() {
  const [foil, setFoil] = useState<GachaFoil>("HOLO");
  const [changedFinish, setChangedFinish] = useState(false);
  const [inspected, setInspected] = useState(false);
  const fine = useFinePointer();
  const reduceMotion = usePrefersReducedMotion();
  const canTilt = fine && !reduceMotion && foil === "HOLO";
  const card = (
    <figure
      className="landing-specimen"
      data-foil={foil}
      onPointerEnter={canTilt ? () => setInspected(true) : undefined}
    >
      <div className="landing-specimen__art">
        <Image
          src="/aeliana/Aeliana.png"
          alt="Aeliana com seu broche de cristal"
          fill
          sizes="(max-width: 700px) 54vw, 320px"
          quality={80}
          className={`foil-art ${FOIL_ART[foil] ?? ""}`}
        />
        <FoilArt foil={foil} />
        {changedFinish && (
          <span key={foil} className="landing-finish-sweep" aria-hidden="true" />
        )}
        {canTilt && inspected && <FoilReflection />}
      </div>
      <figcaption>
        <small>Guardiã glacial</small>
        <strong>Aeliana</strong>
        <span>{foil}</span>
      </figcaption>
    </figure>
  );
  return (
    <div className="landing-preview">
      <div className="landing-preview__stage">
        <div className="landing-deck-stack">
          <div className="landing-card-back" aria-hidden="true">
            <Image
              src="/images/animesice-mascot.svg"
              alt=""
              width={56}
              height={56}
            />
          </div>
          {canTilt ? <HoloTilt amplitude={9}>{card}</HoloTilt> : card}
        </div>
      </div>
      <fieldset className="landing-finishes">
        <legend>Experimente um acabamento</legend>
        {FOIL_FRAGMENTS.map(({ foil: value, label }) => (
          <label key={value} data-foil={value}>
            <input
              type="radio"
              name="acabamento"
              value={value}
              checked={value === foil}
              onChange={() => {
                setFoil(value);
                setChangedFinish(true);
              }}
            />
            <i aria-hidden="true" />
            {label}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
