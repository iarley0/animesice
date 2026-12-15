"use client";

import { useState } from "react";
import type { GachaPull } from "@/types";
import { SectionLabel } from "@/components/common/SectionLabel";
import { GachaCard } from "@/components/gacha/GachaCard";
import { CardPreview } from "@/components/gacha/CardPreview";

/**
 * ProfileGacha — coleção de cartas do gacha: grid poster-first como os
 * favoritos, com total de cartas e valor somado no cabeçalho.
 */
export function ProfileGacha({
  items,
  total,
  totalValue,
  rankPoints,
  globalPoints,
  medals,
  isPrivate,
  loading,
}: {
  items: GachaPull[];
  total: number;
  totalValue: number;
  /** Pontos de rank efetivos (mesmo valor do Ranking); sem o prop (compat), cai para totalValue. */
  rankPoints?: number;
  /** Global Points: soma de value das cartas ACTIVE; sem cartas/pontos, exibe 0. */
  globalPoints?: number;
  medals: Array<{ id: string; name: string; version: number }>;
  isPrivate: boolean;
  loading: boolean;
}) {
  const rank = rankPoints ?? totalValue;
  const global = globalPoints ?? 0;
  const [preview, setPreview] = useState<GachaPull | null>(null);

  if (isPrivate) {
    return (
      <section>
        <SectionLabel level={2}>Cartas</SectionLabel>
        <p className="text-body-sm text-mist-soft">Coleção privada.</p>
      </section>
    );
  }

  if (loading) {
    return (
      <section>
        <SectionLabel level={2}>Cartas</SectionLabel>
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          aria-busy="true"
        >
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton aspect-[3/4]" />
          ))}
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section>
        <SectionLabel level={2}>
          Cartas <span className="shelf-label-data">{total}</span>{" "}
          <span className="shelf-label-data">{rank} pts de rank</span>{" "}
          <span className="shelf-label-data">Global Points: {global}</span>
        </SectionLabel>
        <p className="text-body-sm text-mist-soft">Nenhuma carta ainda.</p>
      </section>
    );
  }

  return (
    <section>
      {preview && (
        <CardPreview pull={preview} onClose={() => setPreview(null)} />
      )}
      <SectionLabel level={2}>
        Cartas <span className="shelf-label-data">{total}</span>{" "}
        <span className="shelf-label-data">{rank} pts de rank</span>{" "}
        <span className="shelf-label-data">Global Points: {global}</span>
      </SectionLabel>
      {medals.length > 0 && (
        <ul
          aria-label="Medalhas de coleção"
          className="mb-4 flex flex-wrap gap-2"
        >
          {medals.map((medal) => (
            <li
              key={`${medal.id}:${medal.version}`}
              className="border border-amber-300/40 px-3 py-2 font-mono text-caption text-amber-300"
            >
              {medal.name} · v{medal.version}
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {items.map((pull) => (
          <button
            key={pull.id}
            type="button"
            onClick={() => setPreview(pull)}
            className="w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
          >
            <GachaCard pull={pull} linkAnime={false} />
          </button>
        ))}
      </div>
    </section>
  );
}
