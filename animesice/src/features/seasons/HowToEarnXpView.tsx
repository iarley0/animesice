"use client";

import Link from "@/runtime/link";
import { useEffect, useState } from "react";
import { PageTitle } from "@/components/ui/PageTitle";
import {
  XP_CATEGORY_LABELS,
  fetchActiveSeason,
  fetchSeasonRules,
  formatCosmeticFrameLabel,
  formatCosmeticStyleLabel,
  formatDedupeFieldsPt,
  getTierBadgeClass,
  type ActiveSeasonResponse,
  type SeasonRulesResponse,
  type XpCategory,
} from "@/lib/seasons-api";

export function HowToEarnXpView() {
  const [rules, setRules] = useState<SeasonRulesResponse | null>(null);
  const [active, setActive] = useState<ActiveSeasonResponse | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchSeasonRules()
      .then((res) => {
        if (mounted) setRules(res);
      })
      .catch(() => {
        if (mounted) setError(true);
      });

    fetchActiveSeason()
      .then((res) => {
        if (mounted) setActive(res);
      })
      .catch(() => {
        // Opcional: regras continuam visíveis mesmo sem temporada ativa.
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-8">
        <PageTitle text="Como ganhar XP" badge="temporadas" />
        <p role="alert" className="mt-4 text-body text-signal">
          Não foi possível carregar as regras oficiais de XP agora. Tente
          novamente em instantes.
        </p>
      </div>
    );
  }

  if (!rules) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-8">
        <PageTitle text="Como ganhar XP" badge="temporadas" />
        <p role="status" className="mt-4 text-body text-mist">
          Carregando regras da temporada…
        </p>
      </div>
    );
  }

  const categories = Object.entries(rules.categoryDailyCaps) as Array<
    [XpCategory, number]
  >;

  return (
    <div className="mx-auto max-w-shelf space-y-8 px-4 py-6 text-snow">
      <div className="space-y-3">
        <PageTitle text="Como ganhar XP" badge="regras oficiais" />
        <p className="max-w-2xl text-body text-mist">
          Cada temporada acumula XP a partir de ações reais na plataforma. A
          fórmula de nível é{" "}
          <code className="rounded bg-panel px-1.5 py-0.5 font-mono text-caption text-ice">
            {rules.levelFormula}
          </code>
          . Os limites diários reiniciam às 00:00 {rules.antiCheat.dailyResetTimezone}.
        </p>
      </div>

      {active?.season && (
        <section
          aria-labelledby="temporada-atual-heading"
          className="rounded-lg border border-ice/30 bg-panel/70 p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-caption uppercase tracking-wider text-ice">
                Temporada em andamento · {active.season.code}
              </p>
              <h2
                id="temporada-atual-heading"
                className="mt-1 font-display text-xl text-snow"
              >
                {active.season.name}
                {active.season.theme ? ` — ${active.season.theme}` : ""}
              </h2>
            </div>
            {active.progress && (
              <div className="flex flex-wrap items-center gap-2 font-mono text-caption">
                <span>Nível {active.progress.level}</span>
                <span className="text-mist">· {active.progress.xp} XP</span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 uppercase tracking-wider ${getTierBadgeClass(active.progress.tier)}`}
                >
                  {active.progress.tier}
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="acoes-xp-heading" className="space-y-4">
        <h2
          id="acoes-xp-heading"
          className="font-display text-lg font-semibold text-snow"
        >
          Ações que concedem XP
        </h2>

        {/* Mobile / 9:16 cards */}
        <ul className="space-y-3 md:hidden">
          {rules.actions.map((item) => (
            <li
              key={item.action}
              className="rounded-lg border border-hairline bg-panel/50 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium text-snow">{item.label}</h3>
                  <p className="mt-1 text-body-sm text-mist">
                    {item.description}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-caption text-ice">
                  +{item.points} XP
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 font-mono text-[11px] uppercase tracking-wider text-mist">
                <span>{XP_CATEGORY_LABELS[item.category]}</span>
                <span>Limite: {item.dailyActionCap}/dia</span>
              </div>
            </li>
          ))}
        </ul>

        {/* Desktop / 16:9 table */}
        <div className="hidden overflow-x-auto rounded-lg border border-hairline md:block">
          <table className="w-full text-left text-body-sm">
            <caption className="sr-only">
              Tabela oficial de ações que concedem XP, pontos e limite diário
            </caption>
            <thead className="border-b border-hairline bg-panel/80 font-mono text-caption uppercase tracking-wider text-mist">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Ação
                </th>
                <th scope="col" className="px-4 py-3">
                  Categoria
                </th>
                <th scope="col" className="px-4 py-3">
                  Pontos
                </th>
                <th scope="col" className="px-4 py-3">
                  Limite diário
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {rules.actions.map((item) => (
                <tr key={item.action} className="bg-ink/40">
                  <td className="px-4 py-3">
                    <p className="font-medium text-snow">{item.label}</p>
                    <p className="text-caption text-mist">{item.description}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-caption text-mist">
                    {XP_CATEGORY_LABELS[item.category]}
                  </td>
                  <td className="px-4 py-3 font-mono text-caption text-ice">
                    +{item.points} XP
                  </td>
                  <td className="px-4 py-3 font-mono text-caption text-snow">
                    {item.dailyActionCap} por dia
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="limites-categoria-heading"
        className="space-y-3"
      >
        <h2
          id="limites-categoria-heading"
          className="font-display text-lg font-semibold text-snow"
        >
          Limite diário por categoria
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map(([cat, cap]) => (
            <div
              key={cat}
              className="rounded-lg border border-hairline bg-panel/50 p-4"
            >
              <p className="font-mono text-caption uppercase tracking-wider text-mist">
                {XP_CATEGORY_LABELS[cat]}
              </p>
              <p className="mt-1 font-display text-xl text-snow">
                {cap} XP/dia
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="niveis-legado-heading" className="space-y-3">
        <h2
          id="niveis-legado-heading"
          className="font-display text-lg font-semibold text-snow"
        >
          Faixas e legado da temporada
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rules.tiers.map((tier) => (
            <div
              key={tier.tier}
              className="rounded-lg border border-hairline bg-panel/50 p-4"
            >
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider ${getTierBadgeClass(tier.tier)}`}
              >
                {tier.tier}
              </span>
              <p className="mt-2 font-display text-lg text-snow">
                A partir de {tier.minXp} XP
              </p>
              <p className="mt-1 text-caption text-mist">
                Moldura: {formatCosmeticFrameLabel(tier.cosmeticFrame)} · Nome:{" "}
                {formatCosmeticStyleLabel(tier.cosmeticStyle)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="reset-anticheat-heading"
        className="space-y-2 rounded-lg border border-hairline bg-panel/40 p-4 text-body-sm text-mist sm:p-5"
      >
        <h2
          id="reset-anticheat-heading"
          className="font-display text-base font-semibold text-snow"
        >
          Reset, deduplicação e legado
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Os limites diários reiniciam às 00:00 {rules.antiCheat.dailyResetTimezone}.
          </li>
          <li>
            Cada evento de XP é registrado de forma{" "}
            {rules.antiCheat.ledgerImmutable ? "imutável" : "auditável"} e
            considerado apenas uma vez por{" "}
            <span className="text-snow">
              {formatDedupeFieldsPt(rules.antiCheat.dedupeBy)}
            </span>
            . Excluir e recriar a mesma ação não gera XP novamente.
          </li>
          <li>
            Ao encerrar uma temporada, seu progresso é salvo no histórico de
            legado e suas badges permanecem visíveis no seu perfil.
          </li>
        </ul>
      </section>

      <div>
        <Link
          href="/comunidade/ranking"
          className="inline-flex min-h-11 items-center border border-hairline px-4 py-2 font-mono text-caption uppercase tracking-wider text-ice transition-colors hover:border-ice hover:text-snow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none"
        >
          Ver ranking da comunidade
        </Link>
      </div>
    </div>
  );
}
