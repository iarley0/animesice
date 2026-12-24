"use client";

import { useState, type FormEvent } from "react";
import Link from "@/runtime/link";
import { api, ApiError, type ImportResult } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { PageTitle } from "@/components/ui/PageTitle";

type Source = "mal" | "anilist";
type Destination = "favorites" | "community-list";
type Mode = "upload" | "username";

export function ImportWizard() {
  const { user } = useAuth();
  const reduceMotion = usePrefersReducedMotion();

  const [source, setSource] = useState<Source>("mal");
  const [mode, setMode] = useState<Mode>("upload");
  const [destination, setDestination] = useState<Destination>("favorites");
  const [listSlug, setListSlug] = useState("");
  const [username, setUsername] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <PageTitle text="Importar lista" badge="MAL / AniList" />
        <div className="rounded-lg border border-hairline bg-panel p-6">
          <p className="text-body-sm text-mist">
            Entre na sua conta para importar seus animes do MyAnimeList ou
            AniList para seus favoritos ou listas.
          </p>
          <div className="mt-4">
            <Link href="/entrar" className="btn-ice">
              Entrar
            </Link>
          </div>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (destination === "community-list" && !listSlug.trim()) {
      setError("Informe o slug da lista da comunidade.");
      return;
    }

    if (mode === "upload" && !file) {
      setError(
        source === "mal"
          ? "Selecione um arquivo XML exportado do MyAnimeList."
          : "Selecione um arquivo JSON exportado do AniList.",
      );
      return;
    }

    if (mode === "username" && !username.trim()) {
      setError("Informe o nome de usuário público.");
      return;
    }

    setBusy(true);
    setProgress(25);

    try {
      let res: ImportResult;
      if (mode === "upload" && file) {
        const formData = new FormData();
        formData.append("source", source);
        formData.append("destination", destination);
        if (destination === "community-list") {
          formData.append("listSlug", listSlug.trim());
        }
        formData.append("file", file);
        setProgress(60);
        res = await api.importUpload(formData);
      } else {
        setProgress(60);
        res = await api.importList({
          source,
          destination,
          ...(destination === "community-list"
            ? { listSlug: listSlug.trim() }
            : {}),
          username: username.trim(),
        });
      }
      setProgress(100);
      setResult(res);
    } catch (err) {
      setProgress(0);
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível concluir a importação agora.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <PageTitle text="Importar lista" badge="MAL / AniList" />

      <p className="text-body-sm text-mist">
        Traga seus animes do MyAnimeList (XML ou usuário público) ou AniList
        (JSON ou usuário público) diretamente para seus favoritos ou para uma
        lista da comunidade.
      </p>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-lg border border-hairline bg-panel p-4 sm:p-6"
        aria-busy={busy}
      >
        <fieldset className="space-y-2">
          <legend className="font-mono text-caption uppercase tracking-wider text-mist">
            1. Plataforma de origem
          </legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["mal", "MyAnimeList"],
                ["anilist", "AniList"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={source === id ? "btn-ice" : "btn-ghost"}
                aria-pressed={source === id}
                onClick={() => {
                  setSource(id);
                  setFile(null);
                  setError(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-mono text-caption uppercase tracking-wider text-mist">
            2. Como importar
          </legend>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={mode === "upload" ? "btn-ice" : "btn-ghost"}
              aria-pressed={mode === "upload"}
              onClick={() => setMode("upload")}
            >
              Enviar arquivo ({source === "mal" ? "XML" : "JSON"})
            </button>
            <button
              type="button"
              className={mode === "username" ? "btn-ice" : "btn-ghost"}
              aria-pressed={mode === "username"}
              onClick={() => setMode("username")}
            >
              Usuário público
            </button>
          </div>

          {mode === "upload" ? (
            <label className="block pt-2 text-body-sm text-mist">
              Arquivo {source === "mal" ? "XML do MyAnimeList" : "JSON do AniList"} (máx. 5 MB)
              <input
                type="file"
                accept={source === "mal" ? ".xml,text/xml,application/xml" : ".json,application/json"}
                className="field mt-1 block w-full py-2"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <label className="block pt-2 text-body-sm text-mist">
              Nome de usuário público no{" "}
              {source === "mal" ? "MyAnimeList" : "AniList"}
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ex.: iarley"
                className="field mt-1 block w-full"
              />
            </label>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-mono text-caption uppercase tracking-wider text-mist">
            3. Destino
          </legend>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={destination === "favorites" ? "btn-ice" : "btn-ghost"}
              aria-pressed={destination === "favorites"}
              onClick={() => setDestination("favorites")}
            >
              Meus favoritos
            </button>
            <button
              type="button"
              className={
                destination === "community-list" ? "btn-ice" : "btn-ghost"
              }
              aria-pressed={destination === "community-list"}
              onClick={() => setDestination("community-list")}
            >
              Lista da comunidade
            </button>
          </div>
          {destination === "community-list" && (
            <label className="block pt-2 text-body-sm text-mist">
              Slug da lista
              <input
                type="text"
                value={listSlug}
                onChange={(e) => setListSlug(e.target.value)}
                placeholder="ex.: meus-animes-favoritos"
                className="field mt-1 block w-full"
              />
            </label>
          )}
        </fieldset>

        {busy && (
          <div className="space-y-2" role="status" aria-live="polite">
            <p className="text-body-sm text-ice">
              Processando e reconciliando títulos…
            </p>
            <div
              className="h-2 w-full overflow-hidden rounded bg-hairline"
              role="progressbar"
              aria-label="Progresso da importação"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-full bg-ice ${
                  reduceMotion ? "" : "transition-all duration-300"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-body-sm text-signal">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="submit"
            className="btn-ice"
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? "Importando…" : "Iniciar importação"}
          </button>
          <Link href="/calendario" className="btn-ghost">
            Ver agenda
          </Link>
        </div>
      </form>

      {result && (
        <section
          aria-label="Resumo da importação"
          className="space-y-5 rounded-lg border border-ice/30 bg-panel p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-ice">
              Resumo da importação
            </h2>
            <span className="font-mono text-caption uppercase text-mist">
              {result.source.toUpperCase()} →{" "}
              {result.destination === "favorites"
                ? "Favoritos"
                : result.listSlug || "Lista"}
            </span>
          </div>

          {result.truncated && (
            <p role="status" className="text-caption text-signal">
              A lista atingiu o limite máximo de importação e foi truncada.
            </p>
          )}

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded border border-hairline bg-ink p-3">
              <dt className="text-caption text-mist">Total</dt>
              <dd className="font-mono text-xl font-semibold text-ice">
                {result.total}
              </dd>
            </div>
            <div className="rounded border border-hairline bg-ink p-3">
              <dt className="text-caption text-mist">Importados</dt>
              <dd className="font-mono text-xl font-semibold text-ice">
                {result.imported}
              </dd>
            </div>
            <div className="rounded border border-hairline bg-ink p-3">
              <dt className="text-caption text-mist">Já existentes</dt>
              <dd className="font-mono text-xl font-semibold text-mist">
                {result.alreadyExisting}
              </dd>
            </div>
            <div className="rounded border border-hairline bg-ink p-3">
              <dt className="text-caption text-mist">Não encontrados</dt>
              <dd className="font-mono text-xl font-semibold text-signal">
                {result.notFound}
              </dd>
            </div>
            <div className="rounded border border-hairline bg-ink p-3">
              <dt className="text-caption text-mist">Inválidos</dt>
              <dd className="font-mono text-xl font-semibold text-signal">
                {result.invalid}
              </dd>
            </div>
          </dl>

          {result.items.notFound.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-display text-body font-semibold text-ice">
                Revisar títulos não encontrados ({result.items.notFound.length})
              </h3>
              <ul className="max-h-64 divide-y divide-hairline overflow-y-auto rounded border border-hairline bg-ink">
                {result.items.notFound.map((item, idx) => (
                  <li
                    key={`${item.externalId ?? item.title}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-body-sm"
                  >
                    <span className="min-w-0 truncate text-mist">
                      {item.title}
                    </span>
                    {item.externalId && (
                      <span className="shrink-0 font-mono text-caption text-mist">
                        ID {item.externalId}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.items.invalid.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-display text-body font-semibold text-signal">
                Entradas inválidas ({result.items.invalid.length})
              </h3>
              <ul className="max-h-48 divide-y divide-hairline overflow-y-auto rounded border border-hairline bg-ink">
                {result.items.invalid.map((item, idx) => (
                  <li
                    key={`${item.externalId ?? item.rawTitle ?? "invalid"}-${idx}-${item.reason}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-body-sm text-mist"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-ice">
                        {item.rawTitle || "Título ausente"}
                      </span>
                      {" — "}
                      {item.reason}
                    </div>
                    {item.externalId && (
                      <span className="shrink-0 font-mono text-caption text-mist">
                        ID {item.externalId}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
