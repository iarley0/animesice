"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, type SeasonalEventResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SEASONAL_EVENT_THEMES } from "@/lib/event-theme";
import { PageTitle } from "@/components/ui/PageTitle";

export function SeasonalEventView() {
  const { user } = useAuth();
  const [event, setEvent] = useState<SeasonalEventResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let active = true;
    api.getCurrentSeasonalEvent().then((value) => { if (active) setEvent(value); })
      .catch(() => { if (active) setError("Não foi possível carregar o evento."); });
    return () => { active = false; };
  }, []);

  async function vote(category: string, option: string) {
    setBusy(category);
    setError("");
    try { setEvent(await api.voteSeasonalEvent(category, option)); }
    catch { setError("Seu voto não foi registrado. Atualize o evento e tente novamente."); }
    finally { setBusy(""); }
  }

  if (error && !event) return <p role="alert" className="mx-auto max-w-shelf px-4 py-8 text-signal">{error}</p>;
  if (!event) return <p className="mx-auto max-w-shelf px-4 py-8 text-mist" aria-busy="true">Carregando evento sazonal…</p>;

  return (
    <main className={`mx-auto max-w-shelf space-y-8 px-4 py-6 ${event.theme === "torii-night" ? "[background-image:radial-gradient(ellipse_at_top,rgba(190,24,93,0.10),transparent_45%)]" : ""}`} data-season={event.season}>
      <PageTitle text={`Evento de ${event.title || SEASONAL_EVENT_THEMES[event.season as keyof typeof SEASONAL_EVENT_THEMES]?.label || "Anime"}`} badge="evento sazonal" />
      {error && <p role="alert" className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">{error}</p>}
      <section className="border border-hairline bg-panel p-5 sm:p-7" aria-labelledby="event-lists-heading">
        <h2 id="event-lists-heading" className="font-display text-xl text-snow">Listas oficiais em destaque</h2>
        {event.featuredLists.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{event.featuredLists.map((list) => (
          <Link key={list.slug} href={`/comunidade/listas/${encodeURIComponent(list.slug)}`} className="block min-h-11 border border-hairline p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
            <span className="font-display text-lg text-ice">{list.title}</span>
            {list.description && <span className="mt-1 block text-body-sm text-mist">{list.description}</span>}
            <span className="mt-3 block font-mono text-caption text-mist">por @{list.owner.userName} · {list._count.items} títulos</span>
          </Link>
        ))}</div> : <p className="mt-3 text-body-sm text-mist">As Listas oficiais serão anunciadas em breve.</p>}
      </section>
      <section className="space-y-3" aria-labelledby="event-votes-heading">
        <h2 id="event-votes-heading" className="font-display text-xl text-snow">Votação rápida</h2>
        {!user && <p className="text-body-sm text-mist">Entre na sua conta para votar uma vez em cada categoria.</p>}
        {event.categories.map((category) => <fieldset key={category.key} className="border border-hairline bg-panel p-4">
          <legend className="px-1 font-display text-lg text-snow">{category.label}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">{category.votes.map((option) => <button key={option.key} type="button" disabled={!user || !!category.myVote || !!busy} aria-label={`Votar em ${option.label} na categoria ${category.label}; ${option.count} votos`} onClick={() => void vote(category.key, option.key)} className="flex min-h-11 items-center justify-between gap-3 border border-hairline px-3 py-2 text-left text-body-sm text-snow transition-colors hover:border-ice/50 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
            <span>{option.label}{category.myVote === option.key ? " · seu voto" : ""}</span><span className="font-mono text-caption text-mist">{busy === category.key ? "…" : option.count}</span>
          </button>)}</div>
          {category.myVote && <p className="mt-2 text-caption text-ice">Voto registrado. Cada conta pode votar uma vez nesta categoria.</p>}
        </fieldset>)}
        {!event.categories.length && <p className="border border-hairline bg-panel p-4 text-body-sm text-mist">As categorias de votação serão divulgadas em breve.</p>}
      </section>
      <section className="border-l-2 border-ice/50 bg-panel p-4" aria-labelledby="event-rewards-heading">
        <h2 id="event-rewards-heading" className="font-display text-lg text-snow">Cosméticos do evento</h2>
        <p className="mt-1 text-body-sm text-mist">O primeiro voto desbloqueia os cosméticos temáticos limitados desta estação.</p>
        {event.unlockedCosmetics.length > 0 && <ul className="mt-3 list-inside list-disc text-body-sm text-ice">{event.unlockedCosmetics.map((key) => <li key={key}>{event.availableCosmetics.find((cosmetic) => cosmetic.key === key)?.name ?? key}</li>)}</ul>}
      </section>
      <Link href="/comunidade/clubes" className="inline-flex min-h-11 items-center border border-hairline px-4 text-body-sm text-ice hover:border-ice/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">Conhecer os Clubes de Anime</Link>
    </main>
  );
}
