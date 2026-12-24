"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import {
  api,
  type AnimeClubSummary,
  type ClubDiscussionMessage,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PageTitle } from "@/components/ui/PageTitle";

export function AnimeClubDetailView({ slug }: { slug: string }) {
  const { user } = useAuth();
  const [club, setClub] = useState<AnimeClubSummary | null>(null);
  const [episode, setEpisode] = useState<number | null>(null);
  const [messages, setMessages] = useState<ClubDiscussionMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .getAnimeClub(slug)
      .then((data) => {
        if (active) {
          setNow(Date.now());
          setClub(data);
        }
      })
      .catch(() => {
        if (active) setError("Clube não encontrado.");
      });
    return () => {
      active = false;
    };
  }, [slug]);

  async function openDiscussion(number: number) {
    if (!slug) return;
    setError("");
    try {
      setMessages(await api.getClubDiscussion(slug, number));
      setEpisode(number);
    } catch {
      setError("A discussão deste episódio ainda não está disponível.");
    }
  }

  async function post(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (episode === null || !text.trim()) return;
    setBusy(true);
    setError("");
    try {
      const message = await api.postClubDiscussion(slug, episode, text);
      setMessages((items) => [...items, message]);
      setText("");
    } catch {
      setError("Não foi possível publicar a mensagem.");
    } finally {
      setBusy(false);
    }
  }

  if (error && !club)
    return (
      <p role="alert" className="mx-auto max-w-shelf px-4 py-8 text-signal">
        {error}
      </p>
    );
  if (!club)
    return (
      <p className="mx-auto max-w-shelf px-4 py-8 text-mist" aria-busy="true">
        Carregando Clube…
      </p>
    );
  return (
    <main className="mx-auto max-w-shelf space-y-6 px-4 py-6">
      <Link
        href="/comunidade/clubes"
        className="inline-flex min-h-11 items-center text-body-sm text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
      >
        ← Todos os Clubes
      </Link>
      <PageTitle text={club.list.title} badge="Clube de Anime" />
      <p className="text-body-sm text-mist">
        {club.animeSlug} · reuniões semanais no Watch2Gether · próxima sessão:
        episódio {club.nextEpisodeNumber}
      </p>
      <section className="space-y-2" aria-labelledby="club-episodes">
        <h2 id="club-episodes" className="font-display text-xl text-snow">
          Episódios e salas
        </h2>
        {club.sessions.map((session) => {
          const available = new Date(session.scheduledAt).getTime() <= now;
          return (
            <article
              key={session.episodeNumber}
              className="flex flex-wrap items-center justify-between gap-3 border border-hairline bg-panel p-3"
            >
              <div>
                <h3 className="text-body-sm text-snow">
                  Episódio {session.episodeNumber}
                </h3>
                <p className="text-caption text-mist">
                  {new Date(session.scheduledAt).toLocaleString("pt-BR")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/sala/${encodeURIComponent(session.room.slug)}`}
                  className="btn-ice min-h-11"
                >
                  {available ? "Entrar na sala" : "Ver sala agendada"}
                </Link>
                {available ? (
                  <button
                    type="button"
                    aria-label={`Abrir discussão do episódio ${session.episodeNumber}`}
                    onClick={() => void openDiscussion(session.episodeNumber)}
                    className="btn-ghost min-h-11"
                  >
                    Discussão
                  </button>
                ) : (
                  <span className="self-center text-caption text-mist">
                    Discussão liberada na reunião
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </section>
      {episode !== null && (
        <section
          className="space-y-3 border border-hairline bg-panel p-4"
          aria-labelledby="episode-discussion"
        >
          <h2
            id="episode-discussion"
            className="font-display text-lg text-snow"
          >
            Discussão · episódio {episode}
          </h2>
          <p className="text-caption text-mist">
            Esta conversa fica isolada neste episódio. Evite spoilers de
            episódios futuros.
          </p>
          {error && (
            <p role="alert" className="text-body-sm text-signal">
              {error}
            </p>
          )}
          <ol className="max-h-96 space-y-3 overflow-y-auto" aria-live="polite">
            {messages.map((message) => (
              <li key={message.id} className="border-b border-hairline pb-2">
                <p className="font-mono text-caption text-ice">
                  @{message.user.userName}
                </p>
                <p className="whitespace-pre-wrap text-body-sm text-snow">
                  {message.content}
                </p>
              </li>
            ))}
          </ol>
          {user ? (
            <form
              className="grid gap-2 sm:grid-cols-[1fr_auto]"
              onSubmit={(event) => void post(event)}
            >
              <label className="sr-only" htmlFor="club-message">
                Mensagem da discussão
              </label>
              <textarea
                id="club-message"
                value={text}
                maxLength={500}
                onChange={(event) => setText(event.target.value)}
                className="field min-h-20"
                placeholder="Comente este episódio sem revelar os próximos…"
              />
              <button
                type="submit"
                disabled={busy || !text.trim()}
                className="btn-ice min-h-11"
              >
                {busy ? "Publicando…" : "Publicar"}
              </button>
            </form>
          ) : (
            <p className="text-body-sm text-mist">
              Entre na sua conta para participar da discussão.
            </p>
          )}
        </section>
      )}
    </main>
  );
}
