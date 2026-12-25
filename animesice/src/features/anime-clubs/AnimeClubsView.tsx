"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, type AnimeClubSummary } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PageTitle } from "@/components/ui/PageTitle";

export function AnimeClubsView() {
  const { user } = useAuth();
  const [clubs, setClubs] = useState<AnimeClubSummary[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.listAnimeClubs().then(setClubs).catch(() => setError("Não foi possível carregar os Clubes.")); }, []);

  async function create(form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy(true); setError("");
    try {
      const club = await api.createAnimeClub({ listSlug: String(data.get("listSlug") ?? "").trim(), animeSlug: String(data.get("animeSlug") ?? "").trim(), firstMeetingAt: new Date(String(data.get("meeting") ?? "")).toISOString() });
      setClubs((existing) => [club, ...existing]);
      form.reset();
    } catch { setError("Não foi possível criar o Clube. Confirme a Lista, o anime e a data futura."); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-shelf space-y-6 px-4 py-6">
    <PageTitle text="Clubes de Anime" badge="Watch2Gether" />
    <p className="max-w-2xl text-body-sm text-mist">Uma Lista da comunidade, um episódio por semana e uma conversa separada para cada episódio.</p>
    {error && <p role="alert" className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">{error}</p>}
    {user && <details className="border border-hairline bg-panel p-4"><summary className="min-h-11 cursor-pointer py-2 font-display text-lg text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">Vincular uma Lista a um Clube</summary>
      <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void create(e.currentTarget); }}>
        <label className="text-body-sm text-mist">Slug da Lista<input name="listSlug" required aria-label="Slug da Lista" className="field mt-1 min-h-11 w-full" placeholder="minhas-listas-de-anime" /></label>
        <label className="text-body-sm text-mist">Slug do anime na Lista<input name="animeSlug" required aria-label="Slug do anime na Lista" className="field mt-1 min-h-11 w-full" placeholder="anime-exemplo" /></label>
        <label className="text-body-sm text-mist">Primeira reunião<input name="meeting" required type="datetime-local" aria-label="Data da primeira reunião" className="field mt-1 min-h-11 w-full" /></label>
        <button type="submit" disabled={busy} className="btn-ice min-h-11 sm:col-span-3">{busy ? "Criando…" : "Criar Clube semanal"}</button>
      </form>
    </details>}
    {clubs.length ? <div className="grid gap-3 sm:grid-cols-2">{clubs.map((club) => <article key={club.id} className="border border-hairline bg-panel p-4">
      <p className="font-mono text-caption uppercase tracking-wider text-ice">{club.animeSlug}</p><h2 className="mt-1 font-display text-xl text-snow">{club.list.title}</h2>
      <p className="mt-2 text-body-sm text-mist">Próxima sessão: episódio {club.nextEpisodeNumber} · {new Date(club.nextMeetingAt).toLocaleString("pt-BR")}</p>
      <Link className="mt-3 inline-flex min-h-11 items-center text-body-sm text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice" href={`/comunidade/clubes/${encodeURIComponent(club.slug)}`}>Abrir Clube</Link>
    </article>)}</div> : <p className="border border-hairline bg-panel p-4 text-body-sm text-mist">Nenhum Clube ativo. O dono de uma Lista pública pode vincular um anime dela.</p>}
  </main>;
}
