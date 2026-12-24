"use client";
import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, request } from "@/lib/api";
import type { Anime, Genre } from "@/types";
import { useAuth } from "@/lib/auth-context";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { PageTitle } from "@/components/ui/PageTitle";
import { AnimeCard } from "./AnimeCard";
import { AddToListButton } from "@/features/community-lists/AddToListButton";

type Trend = Anime & {
  views: number;
  comments: number;
  additions: number;
  score: number;
};
type Result = {
  data: Trend[];
  weights: { views: number; comments: number; additions: number };
};
const periods = [
  ["24h", "24 horas"],
  ["7d", "7 dias"],
  ["30d", "30 dias"],
];
export function Discovery({ random = false }: { random?: boolean }) {
  const { user } = useAuth();
  const reduceMotion = usePrefersReducedMotion();
  const [genres, setGenres] = useState<Genre[]>([]);
  const [period, select] = useState("24h");
  const [query, filter] = useState("");
  const [recent, remember] = useState<string[]>([]);
  const [roll, draw] = useState(0);
  const [anime, setAnime] = useState<Anime | null>();
  const [results, setResults] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    api
      .adminListGenres()
      .then(setGenres)
      .catch(() => setError("Gêneros indisponíveis."));
  }, []);
  useEffect(() => {
    let live = true;
    const q = new URLSearchParams(query);
    if (!user?.id) {
      q.delete("listMode");
      q.delete("excludeWatched");
      q.delete("excludeInLists");
    }
    if (!random) q.set("window", period);
    if (random && recent.length) q.set("excludeIds", recent.join(","));
    const job = random
      ? api.getRandomAnime(q).then((a) => {
          if (live) {
            setAnime(a);
            setError("");
          }
        })
      : request<Result>("/anime/tendencias?" + q).then((v) => {
          if (live) {
            setResults(v);
            setError("");
          }
        });
    job
      .catch(() => {
        if (live) setError("Não foi possível consultar o catálogo.");
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [period, query, random, roll, recent, user?.id]);
  function refresh() {
    setBusy(true);
    setError("");
    draw((n) => n + 1);
  }
  return (
    <div className="mx-auto max-w-shelf space-y-6 px-4 py-8">
      <PageTitle
        text={random ? "Surpreenda-me" : "Tendências"}
        badge={random ? "Descoberta" : "Em alta"}
      />
      {!random && (
        <div className="flex flex-wrap gap-2">
          {periods.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="btn-filter flex-1 px-1 text-label sm:flex-none sm:px-3 sm:text-body-sm"
              aria-pressed={period === id}
              onClick={() => {
                select(id);
                refresh();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <form
        className="grid grid-cols-2 items-end gap-3 rounded border border-hairline bg-panel p-4 text-sm sm:flex sm:flex-wrap sm:[&>label]:flex-auto [&>label]:min-w-0 [&_.field]:mt-1"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new URLSearchParams();
          new FormData(e.currentTarget).forEach((value, key) => {
            if (value) q.set(key, String(value));
          });
          filter(q.toString());
          remember([]);
          refresh();
        }}
      >
        <label>
          Gênero
          <select name="genre" className="field block min-h-11">
            <option value="">Todos</option>
            {genres.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Áudio
          <select name="audio" className="field block min-h-11">
            <option value="">Todos</option>
            <option value="DUBLADO">Dublado</option>
            <option value="LEGENDADO">Legendado</option>
          </select>
        </label>
        {random && (
          <>
            <label>
              Tipo
              <select name="type" className="field block min-h-11">
                <option value="">Todos</option>
                <option value="TV">Série</option>
                <option value="MOVIE">Filme</option>
                <option>OVA</option>
                <option>ONA</option>
                <option value="SPECIAL">Especial</option>
              </select>
            </label>
            <label>
              Nota mínima
              <input
                name="minRating"
                type="number"
                min={0}
                max={10}
                step={0.1}
                className="field block min-h-11 sm:w-28"
              />
            </label>
            <label>
              Mood / clima
              <input
                name="mood"
                type="text"
                maxLength={80}
                placeholder="ex.: intenso, leve"
                className="field block min-h-11 sm:w-36"
              />
            </label>
            <label>
              Tag
              <input
                name="tag"
                type="text"
                maxLength={80}
                placeholder="ex.: isekai"
                className="field block min-h-11 sm:w-32"
              />
            </label>
            <label>
              Ep. mín.
              <input
                name="minEpisodes"
                type="number"
                min={1}
                max={5000}
                className="field block min-h-11 sm:w-24"
              />
            </label>
            <label>
              Ep. máx.
              <input
                name="maxEpisodes"
                type="number"
                min={1}
                max={5000}
                className="field block min-h-11 sm:w-24"
              />
            </label>
            {user && (
              <>
                <label>
                  Baseado nas minhas Listas
                  <select name="listMode" className="field block min-h-11">
                    <option value="">Todo o catálogo</option>
                    <option value="all">Todas as minhas listas</option>
                    <option value="favorites">Meus favoritos</option>
                    <option value="saved">Listas salvas</option>
                    <option value="owned">Listas criadas</option>
                    <option value="watchlist">Watchlist</option>
                  </select>
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <input className="size-4 shrink-0 accent-ice" type="checkbox" name="excludeWatched" value="true" />{" "}
                  Não visto
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <input className="size-4 shrink-0 accent-ice" type="checkbox" name="excludeInLists" value="true" />{" "}
                  Fora das minhas listas
                </label>
              </>
            )}
          </>
        )}
        <button type="submit" className="btn-ice col-span-2" aria-busy={busy} disabled={busy}>
          {busy ? "Buscando…" : random ? "Sortear" : "Aplicar"}
        </button>
      </form>
      {busy ? (
        <p role="status">Consultando catálogo…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : random ? (
        anime ? (
          <article
            key={anime.id}
            className={`grid gap-6 rounded-lg border border-ice/20 bg-linear-to-br from-ice/10 to-panel p-4 sm:p-6 md:grid-cols-[15rem_minmax(0,1fr)] ${
              reduceMotion ? "" : "transition-opacity duration-300"
            }`}
          >
            <div className="mx-auto w-full max-w-60">
              <AnimeCard anime={anime} showListAction={false} />
            </div>
            <div className="space-y-5 [overflow-wrap:anywhere]">
              <p className="font-mono text-sm uppercase text-ice">
                {anime.format} · {anime.audio} · ★ {anime.rating ?? "—"}
              </p>
              <h2 className="font-display text-3xl">{anime.title}</h2>
              <p>{anime.genres?.map((g) => g.name).join(" · ")}</p>
              <p className="max-w-prose text-mist">
                {anime.synopsis || "Sem sinopse disponível."}
              </p>
              <div className="grid gap-2 sm:flex sm:flex-wrap">
                <Link
                  className="btn-ice"
                  href={
                    "/animes/" +
                    anime.slug +
                    (anime.episodes?.length
                      ? "/" + anime.episodes[0].number
                      : "")
                  }
                >
                  Assistir
                </Link>
                <AddToListButton animeId={anime.id} />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    remember((ids) => [...ids, anime.id].slice(-10));
                    refresh();
                  }}
                >
                  Outro
                </button>
              </div>
            </div>
          </article>
        ) : (
          <p>
            Nenhum novo título encontrado. Ajuste os filtros ou sorteie
            novamente para reiniciar.
          </p>
        )
      ) : (
        results && (
          <>
            <details>
              <summary className="min-h-11 py-2 text-ice hover:underline">
                Como calculamos a tendência?
              </summary>
              Cada visualização vale {results.weights.views}, cada novo favorito
              ou adição à lista pessoal vale {results.weights.additions} e cada
              comentário visível vale {results.weights.comments} pontos no
              período.
            </details>
            <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {results.data.map((a, i) => (
                <li key={a.id}>
                  <AnimeCard anime={a} />
                  <strong className="text-ice">
                    #{i + 1} · {a.score} pts
                  </strong>
                  <p className="text-sm text-mist">
                    {a.views} visualizações · {a.additions} adições ·{" "}
                    {a.comments} comentários
                  </p>
                </li>
              ))}
            </ol>
            {!results.data.length && (
              <p>Ainda sem atividade. Tente outro período ou gênero.</p>
            )}
          </>
        )
      )}
    </div>
  );
}
