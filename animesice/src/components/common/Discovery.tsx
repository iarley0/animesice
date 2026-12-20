"use client";
import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, request } from "@/lib/api";
import type { Anime, Genre } from "@/types";
import { useAuth } from "@/lib/auth-context";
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
  ["24h", "Hoje (24h)"],
  ["7d", "Semana (7d)"],
  ["30d", "Mês (30d)"],
];
export function Discovery({ random = false }: { random?: boolean }) {
  const { user } = useAuth();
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
    if (!random) q.set("window", period);
    if (random && recent.length) q.set("excludeIds", recent.join(","));
    const job = random
      ? api.getRandomAnime(q).then((a) => {
          if (live) setAnime(a);
        })
      : request<Result>("/anime/tendencias?" + q).then((v) => {
          if (live) setResults(v);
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
              className="btn-ghost aria-pressed:border-ice aria-pressed:text-ice"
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
        className="flex flex-wrap items-end gap-4 border border-hairline bg-panel p-5 text-sm"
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
                className="field block min-h-11 w-28"
              />
            </label>
            {user && (
              <>
                <label className="py-3">
                  <input type="checkbox" name="excludeWatched" value="true" />{" "}
                  Não visto
                </label>
                <label className="py-3">
                  <input type="checkbox" name="excludeInLists" value="true" />{" "}
                  Fora das minhas listas
                </label>
              </>
            )}
          </>
        )}
        <button className="btn-primary" disabled={busy}>
          {random ? "Sortear" : "Aplicar"}
        </button>
      </form>
      {busy ? (
        <p role="status">Consultando catálogo…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : random ? (
        anime ? (
          <article className="grid gap-6 rounded-lg border border-ice/20 bg-linear-to-br from-ice/10 to-panel p-6 md:grid-cols-[15rem_1fr]">
            <div className="mx-auto w-full max-w-60">
              <AnimeCard anime={anime} />
            </div>
            <div className="space-y-5">
              <p className="font-mono text-sm uppercase text-ice">
                {anime.format} · {anime.audio} · ★ {anime.rating ?? "—"}
              </p>
              <h2 className="font-display text-3xl">{anime.title}</h2>
              <p>{anime.genres?.map((g) => g.name).join(" · ")}</p>
              <p className="max-w-prose text-mist">
                {anime.synopsis || "Sem sinopse disponível."}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  className="btn-primary"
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
              <summary className="cursor-pointer text-ice">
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
