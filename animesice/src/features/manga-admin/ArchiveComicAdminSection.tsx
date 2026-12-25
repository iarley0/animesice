"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "@/runtime/link";
import { request } from "@/lib/api";
import type { ArchiveComic } from "@/features/manga/archive-org";

const input =
  "min-h-11 w-full border border-hairline bg-ink px-3 py-2 text-body-sm text-snow placeholder:text-mist/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/70";

const emptyForm = () => ({
  identifier: "",
  title: "",
  subtitle: "HQ externa via Internet Archive",
  synopsis: "",
  sourceLabel: "Internet Archive",
  sort: "0",
});

export function ArchiveComicAdminSection() {
  const [items, setItems] = useState<ArchiveComic[]>([]);
  const [selected, setSelected] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const current = items.find((item) => item.identifier === selected);

  async function refresh() {
    const data = await request<ArchiveComic[]>("/admin/mangas/archive");
    setItems(data);
  }

  useEffect(() => {
    refresh().catch((e: Error) =>
      setError(e.message || "Falha ao carregar obras do Internet Archive."),
    );
  }, []);

  function startNew() {
    setSelected("");
    setForm(emptyForm());
    setError("");
    setMessage("");
  }

  function selectItem(item: ArchiveComic) {
    setSelected(item.identifier);
    setForm({
      identifier: item.identifier,
      title: item.title,
      subtitle: item.subtitle,
      synopsis: item.synopsis,
      sourceLabel: item.sourceLabel,
      sort: String(item.sort),
    });
    setError("");
    setMessage("");
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const sortValue = Number(form.sort);
      if (
        form.sort.trim() === "" ||
        !Number.isInteger(sortValue) ||
        sortValue < 0 ||
        sortValue > 10000
      ) {
        setError("Ordem deve ser um número inteiro entre 0 e 10000.");
        setBusy(false);
        return;
      }
      const trimmedSubtitle = form.subtitle.trim();
      const trimmedSourceLabel = form.sourceLabel.trim();
      const payload = {
        ...(current ? {} : { identifier: form.identifier.trim() }),
        title: form.title.trim(),
        ...(current
          ? { subtitle: trimmedSubtitle, sourceLabel: trimmedSourceLabel }
          : {
              ...(trimmedSubtitle ? { subtitle: trimmedSubtitle } : {}),
              ...(trimmedSourceLabel ? { sourceLabel: trimmedSourceLabel } : {}),
            }),
        synopsis: form.synopsis.trim(),
        sort: sortValue,
      };
      const saved = await request<ArchiveComic>(
        `/admin/mangas/archive${
          current ? `/${encodeURIComponent(current.identifier)}` : ""
        }`,
        {
          method: current ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      await refresh();
      setSelected(saved.identifier);
      setMessage(
        current ? "Obra externa atualizada." : "Obra externa cadastrada.",
      );
    } catch (e) {
      setError(
        (e as Error).message || "Não foi possível salvar a obra externa.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleAvailability(item: ArchiveComic) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request<ArchiveComic>(
        `/admin/mangas/archive/${encodeURIComponent(item.identifier)}/availability`,
        {
          method: "PATCH",
          body: JSON.stringify({ enabled: !item.enabled }),
        },
      );
      await refresh();
      setMessage(
        !item.enabled ? "Obra externa ativada." : "Obra externa desativada.",
      );
    } catch (e) {
      setError(
        (e as Error).message || "Falha ao atualizar disponibilidade.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: ArchiveComic) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Remover "${item.title}" do catálogo externo?`)
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(
        `/admin/mangas/archive/${encodeURIComponent(item.identifier)}`,
        { method: "DELETE" },
      );
      if (selected === item.identifier) startNew();
      await refresh();
      setMessage("Obra externa removida.");
    } catch (e) {
      setError((e as Error).message || "Falha ao remover obra externa.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="admin-archive-comics-heading"
      className="space-y-4 border border-hairline bg-panel p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="shelf-label">Internet Archive</p>
          <h2
            id="admin-archive-comics-heading"
            className="font-display text-display-md text-snow"
          >
            Obras externas (Archive.org)
          </h2>
          <p className="font-sans text-caption text-mist">
            Apenas o identifier oficial é salvo. As URLs do visualizador são
            derivadas no servidor.
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost min-h-11"
          onClick={startNew}
          disabled={busy}
        >
          Nova obra externa
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-2">
          {items.length === 0 ? (
            <p className="border border-hairline bg-ink p-3 text-body-sm text-mist">
              Nenhuma obra do Internet Archive cadastrada.
            </p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.identifier}
                  className={`flex flex-wrap items-center justify-between gap-3 border p-3 ${
                    selected === item.identifier
                      ? "border-ice bg-ink"
                      : "border-hairline bg-ink/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectItem(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate font-sans text-body-sm font-semibold text-snow">
                      {item.title}
                    </p>
                    <p className="truncate font-mono text-caption text-mist">
                      {item.identifier} ·{" "}
                      {item.enabled ? "Ativa" : "Desativada"} · ordem {item.sort}
                    </p>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.enabled && (
                      <Link
                        href={`/mangas/archive/${encodeURIComponent(item.identifier)}`}
                        className="btn-ghost min-h-9 px-2 text-caption"
                      >
                        Abrir
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn-ghost min-h-9 px-2 text-caption"
                      disabled={busy}
                      onClick={() => toggleAvailability(item)}
                    >
                      {item.enabled ? "Desativar" : "Ativar"}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost min-h-9 px-2 text-caption text-signal"
                      disabled={busy}
                      onClick={() => handleDelete(item)}
                    >
                      Remover
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-caption text-mist">
              <span>Identifier do Archive.org</span>
              <input
                className={input}
                required
                disabled={Boolean(current) || busy}
                placeholder="ex.: ordem-paranormal-o-segredo-na-floresta-parte-1"
                value={form.identifier}
                onChange={(e) =>
                  setForm((old) => ({ ...old, identifier: e.target.value }))
                }
              />
            </label>
            <label className="space-y-1 text-caption text-mist">
              <span>Ordem</span>
              <input
                className={input}
                type="number"
                min={0}
                max={10000}
                disabled={busy}
                value={form.sort}
                onChange={(e) =>
                  setForm((old) => ({ ...old, sort: e.target.value }))
                }
              />
            </label>
          </div>

          <label className="block space-y-1 text-caption text-mist">
            <span>Título</span>
            <input
              className={input}
              required
              disabled={busy}
              value={form.title}
              onChange={(e) =>
                setForm((old) => ({ ...old, title: e.target.value }))
              }
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-caption text-mist">
              <span>Subtítulo</span>
              <input
                className={input}
                disabled={busy}
                value={form.subtitle}
                onChange={(e) =>
                  setForm((old) => ({ ...old, subtitle: e.target.value }))
                }
              />
            </label>
            <label className="space-y-1 text-caption text-mist">
              <span>Rótulo da fonte</span>
              <input
                className={input}
                disabled={busy}
                value={form.sourceLabel}
                onChange={(e) =>
                  setForm((old) => ({ ...old, sourceLabel: e.target.value }))
                }
              />
            </label>
          </div>

          <label className="block space-y-1 text-caption text-mist">
            <span>Sinopse</span>
            <textarea
              className={`${input} min-h-24`}
              required
              disabled={busy}
              value={form.synopsis}
              onChange={(e) =>
                setForm((old) => ({ ...old, synopsis: e.target.value }))
              }
            />
          </label>

          <button type="submit" className="btn-ice min-h-11" disabled={busy}>
            {current ? "Salvar alterações" : "Cadastrar obra"}
          </button>
        </form>
      </div>

      <div aria-live="polite" role={error ? "alert" : "status"}>
        {error && (
          <p className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
            {error}
          </p>
        )}
        {message && <p className="p-3 text-body-sm text-ice">{message}</p>}
      </div>
    </section>
  );
}
