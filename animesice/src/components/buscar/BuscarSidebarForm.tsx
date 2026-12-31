"use client";

import { useRef, type FormEvent } from "react";
import { useRouter } from "@/runtime/navigation";
import { SearchField } from "@/components/ui/SearchField";
import {
  BUSCAR_AUDIO_OPTIONS,
  BUSCAR_FORMAT_OPTIONS,
  BUSCAR_SEASON_OPTIONS,
  BUSCAR_SORT_OPTIONS,
  BUSCAR_STATUS_OPTIONS,
  BUSCAR_YEARS,
  DEFAULT_BUSCAR_SORT,
  buildBuscarHref,
  type BuscarState,
} from "@/lib/buscar-params";
import type { Genre } from "@/types";

interface BuscarSidebarFormProps {
  state: BuscarState;
  visibleGenres: Genre[];
}

function readFormState(form: HTMLFormElement): BuscarState {
  const fd = new FormData(form);
  return {
    q: String(fd.get("q") ?? "").trim(),
    genres: fd
      .getAll("genres")
      .map((value) => String(value).trim())
      .filter(Boolean),
    adult: fd.get("adult") === "1",
    audio: String(fd.get("audio") ?? ""),
    format: String(fd.get("format") ?? ""),
    status: String(fd.get("status") ?? ""),
    year: String(fd.get("year") ?? ""),
    season: String(fd.get("season") ?? ""),
    sort: String(fd.get("sort") ?? ""),
    page: 1,
  };
}

export function BuscarSidebarForm({
  state,
  visibleGenres,
}: BuscarSidebarFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement | null>(null);
  const selectedGenres = new Set(state.genres);

  // Chave baseada na query sincronizada: ao remover chip ou navegar via URL,
  // inputs, checkboxes e selects são atualizados imediatamente.
  const formKey = [
    state.q,
    state.genres.join(","),
    state.adult ? "1" : "0",
    state.audio,
    state.format,
    state.status,
    state.year,
    state.season,
    state.sort,
  ].join("|");

  const handleImmediateChange = () => {
    if (!formRef.current) return;
    router.push(buildBuscarHref(readFormState(formRef.current)));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(buildBuscarHref(readFormState(event.currentTarget)));
  };

  return (
    <aside className="hidden w-56 shrink-0 md:block">
      <form
        key={formKey}
        ref={formRef}
        className="space-y-4"
        method="get"
        action="/buscar"
        onSubmit={handleSubmit}
      >
        {/* O input visível abaixo já envia name="q" — sem hidden duplicado,
            que gerava q=...&q=... e quebrava o .trim(). */}
        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Busca
          </legend>
          <SearchField
            name="q"
            defaultValue={state.q}
            placeholder="Título..."
            aria-label="Buscar por título"
            maxLength={100}
          />
        </fieldset>

        {visibleGenres.length > 0 && (
          <fieldset>
            <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
              Gêneros
            </legend>
            <div className="max-h-48 space-y-1 overflow-y-auto [scrollbar-width:thin]">
              {visibleGenres.map((g) => (
                <label
                  key={g.id}
                  className="flex cursor-pointer items-center gap-2 text-body-sm text-mist transition-colors hover:text-ice"
                >
                  <input
                    type="checkbox"
                    name="genres"
                    value={g.slug}
                    defaultChecked={selectedGenres.has(g.slug)}
                    className="accent-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
                  />
                  {g.name}
                  {g._count && (
                    <span className="font-mono text-caption text-mist-soft tabular-nums">
                      {g._count.animes}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset>
          <label className="flex cursor-pointer items-center gap-2 text-body-sm text-mist transition-colors hover:text-ice">
            <input
              type="checkbox"
              name="adult"
              value="1"
              defaultChecked={state.adult}
              className="accent-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
            />
            Conteúdo adulto (+18)
          </label>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Áudio
          </legend>
          <select
            name="audio"
            defaultValue={state.audio}
            aria-label="Áudio"
            onChange={handleImmediateChange}
            className="field min-h-11"
          >
            {BUSCAR_AUDIO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Formato
          </legend>
          <select
            name="format"
            defaultValue={state.format}
            aria-label="Formato"
            className="field min-h-11"
          >
            {BUSCAR_FORMAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Status
          </legend>
          <select
            name="status"
            defaultValue={state.status}
            aria-label="Status"
            onChange={handleImmediateChange}
            className="field min-h-11"
          >
            {BUSCAR_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Ano
          </legend>
          <select
            name="year"
            defaultValue={state.year}
            aria-label="Ano"
            className="field min-h-11"
          >
            <option value="">Todos</option>
            {BUSCAR_YEARS.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Temporada
          </legend>
          <select
            name="season"
            defaultValue={state.season}
            aria-label="Temporada"
            className="field min-h-11"
          >
            {BUSCAR_SEASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
            Ordenar por
          </legend>
          <select
            name="sort"
            defaultValue={state.sort || DEFAULT_BUSCAR_SORT}
            aria-label="Ordenar por"
            onChange={handleImmediateChange}
            className="field min-h-11"
          >
            {BUSCAR_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </fieldset>

        <button
          type="submit"
          className="btn-ice w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          Filtrar
        </button>
      </form>
    </aside>
  );
}
