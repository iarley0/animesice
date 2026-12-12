"use client";

import { FormEvent, useEffect, useState } from "react";
import { request } from "@/lib/api";

type Chapter = {
  id: string;
  number: number;
  title: string;
  language: string;
  pageCount: number;
  enabled: boolean;
  credits: string;
  sourceUrl: string;
  license: string;
};
type Manga = {
  slug: string;
  title: string;
  alternativeTitles: string[];
  synopsis: string;
  author: string | null;
  artist: string | null;
  genres: string[];
  languages: string[];
  status: "ONGOING" | "COMPLETED" | "HIATUS" | "CANCELLED";
  enabled: boolean;
  credits: string;
  sourceUrl: string;
  license: string;
  chapters: Chapter[];
};
const input =
  "min-h-11 w-full border border-hairline bg-ink px-3 py-2 text-body-sm text-snow placeholder:text-mist/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/70";
const emptyForm = () => ({
  slug: "",
  title: "",
  alternativeTitles: "",
  synopsis: "",
  author: "",
  artist: "",
  genres: "",
  status: "ONGOING",
  credits: "",
  sourceUrl: "",
  license: "",
});

export default function MangaAdmin() {
  const [items, setItems] = useState<Manga[]>([]);
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [form, setForm] = useState({
    ...emptyForm(),
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (
      !files[0] ||
      !["image/jpeg", "image/png", "image/webp"].includes(files[0].type)
    ) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(files[0]);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [files]);
  const refresh = async () => {
    const data = await request<Manga[]>("/admin/mangas");
    setItems(data);
  };
  useEffect(() => {
    refresh().catch((e: Error) => setError(e.message));
  }, []);
  const current = items.find((item) => item.slug === selected);
  const update = (key: keyof typeof form, value: string) =>
    setForm((old) => ({ ...old, [key]: value }));
  async function saveManga(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...(current ? {} : { slug: form.slug }),
        title: form.title,
        alternativeTitles: form.alternativeTitles
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
        synopsis: form.synopsis,
        status: form.status,
        credits: form.credits,
        sourceUrl: form.sourceUrl,
        license: form.license,
        author: form.author || undefined,
        artist: form.artist || undefined,
        genres: form.genres
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      };
      await request(
        `/admin/mangas${current ? `/${encodeURIComponent(current.slug)}` : ""}`,
        {
          method: current ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      await refresh();
      const savedSlug = current?.slug ?? form.slug.trim();
      setSelected(savedSlug);
      setMessage("Metadados salvos.");
    } catch (e) {
      setError((e as Error).message || "Não foi possível salvar os metadados.");
    } finally {
      setBusy(false);
    }
  }
  async function importChapter(event: FormEvent) {
    event.preventDefault();
    if (!current) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = new FormData(event.currentTarget as HTMLFormElement);
      [...files]
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true }),
        )
        .forEach((file) => data.append("pages", file));
      await request(
        `/admin/mangas/${encodeURIComponent(current.slug)}/chapters`,
        {
          method: "POST",
          body: data,
        },
      );
      await refresh();
      setFiles([]);
      setFileInputKey((key) => key + 1);
      setMessage("Capítulo importado ou atualizado com sucesso.");
    } catch (e) {
      setError((e as Error).message || "Falha ao importar capítulo.");
    } finally {
      setBusy(false);
    }
  }
  async function availability(url: string, enabled: boolean) {
    setBusy(true);
    setError("");
    try {
      await request(url, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      });
      await refresh();
      setMessage("Disponibilidade atualizada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <header>
        <p className="shelf-label">Conteúdo licenciado</p>
        <h1 className="font-display text-display-xl text-snow">
          Administração de mangás
        </h1>
        <p className="mt-2 text-body-sm text-mist">
          Cadastre metadados e importe páginas autorizadas em ordem.
        </p>
      </header>
      <div className="grid gap-5 xl:grid-cols-[minmax(16rem,1fr)_2fr]">
        <section className="admin-card p-4">
          <h2 className="shelf-label">Títulos</h2>
          <label className="sr-only" htmlFor="manga-choice">
            Selecionar título
          </label>
          <select
            id="manga-choice"
            className={`${input} mt-2`}
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setFiles([]);
              const m = items.find((x) => x.slug === e.target.value);
              if (m) {
                setForm({
                  slug: m.slug,
                  title: m.title,
                  alternativeTitles: m.alternativeTitles.join("\n"),
                  synopsis: m.synopsis,
                  genres: m.genres.join(", "),
                  author: m.author || "",
                  artist: m.artist || "",
                  status: m.status,
                  credits: m.credits,
                  sourceUrl: m.sourceUrl,
                  license: m.license,
                });
              } else setForm(emptyForm());
            }}
          >
            <option value="">Novo mangá</option>
            {items.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.title}
                {m.enabled ? "" : " (indisponível)"}
              </option>
            ))}
          </select>
          <ul className="mt-4 space-y-2">
            {items.map((m) => (
              <li key={m.slug}>
                <button
                  className="admin-tab w-full text-left"
                  type="button"
                  onClick={() => {
                    setSelected(m.slug);
                    setFiles([]);
                    setForm({
                      slug: m.slug,
                      title: m.title,
                      alternativeTitles: m.alternativeTitles.join("\n"),
                      synopsis: m.synopsis,
                      genres: m.genres.join(", "),
                      author: m.author || "",
                      artist: m.artist || "",
                      status: m.status,
                      credits: m.credits,
                      sourceUrl: m.sourceUrl,
                      license: m.license,
                    });
                  }}
                >
                  {m.title}
                  <span className="ml-2 text-caption text-mist">
                    {m.chapters.length} caps.
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-5">
          <form
            className="admin-card grid gap-3 p-4 sm:grid-cols-2"
            onSubmit={saveManga}
          >
            <h2 className="shelf-label sm:col-span-2">
              Metadados e proveniência
            </h2>
            {(
              [
                ["slug", "Identificador (slug)"],
                ["title", "Título"],
                ["alternativeTitles", "Títulos alternativos (um por linha)"],
                ["author", "Autor"],
                ["artist", "Artista"],
                ["genres", "Gêneros (separados por vírgula)"],
                ["credits", "Créditos"],
                ["sourceUrl", "URL da fonte"],
                ["license", "Licença"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-caption text-mist">
                {label}
                {key === "alternativeTitles" ? (
                  <textarea
                    className={input}
                    rows={3}
                    value={form[key]}
                    onChange={(e) => update(key, e.target.value)}
                  />
                ) : (
                  <input
                    required={
                      ![
                        "author",
                        "artist",
                        "alternativeTitles",
                        "genres",
                      ].includes(key)
                    }
                    pattern={
                      key === "slug" ? "[a-z0-9]+(-[a-z0-9]+)*" : undefined
                    }
                    title={
                      key === "slug"
                        ? "Use letras minúsculas, números e hífens, sem espaços nas extremidades."
                        : undefined
                    }
                    className={input}
                    value={form[key]}
                    disabled={key === "slug" && !!current}
                    onChange={(e) => update(key, e.target.value)}
                  />
                )}
              </label>
            ))}
            <label className="text-caption text-mist">
              Situação
              <select
                className={input}
                value={form.status}
                onChange={(e) => update("status", e.target.value)}
              >
                {[
                  ["ONGOING", "Em andamento"],
                  ["COMPLETED", "Concluído"],
                  ["HIATUS", "Em hiato"],
                  ["CANCELLED", "Cancelado"],
                ].map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-caption text-mist sm:col-span-2">
              Sinopse
              <textarea
                required
                className={input}
                rows={3}
                value={form.synopsis}
                onChange={(e) => update("synopsis", e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button disabled={busy} className="btn-ice">
                Salvar metadados
              </button>
              {current && (
                <button
                  type="button"
                  disabled={busy}
                  className="btn-ghost"
                  onClick={() =>
                    availability(
                      `/admin/mangas/${encodeURIComponent(current.slug)}/availability`,
                      !current.enabled,
                    )
                  }
                >
                  {current.enabled ? "Desativar título" : "Ativar título"}
                </button>
              )}
            </div>
          </form>
          {current && (
            <form
              key={current.slug}
              className="admin-card space-y-3 p-4"
              onSubmit={importChapter}
            >
              <h2 className="shelf-label">Importar / reimportar capítulo</h2>
              <p className="text-caption text-mist">
                Arquivos serão enviados em ordem alfanumérica do nome (ex.: 1, 2
                … 10). Reimportar mesmo número e idioma substitui páginas.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["number", "Número"],
                    ["title", "Título do capítulo"],
                    ["language", "Idioma"],
                    ["credits", "Créditos"],
                    ["sourceUrl", "URL da fonte"],
                    ["license", "Licença"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="text-caption text-mist">
                    {label}
                    <input
                      name={key}
                      required
                      className={input}
                      defaultValue={
                        key === "language"
                          ? "pt-BR"
                          : key === "credits"
                            ? current.credits
                            : key === "sourceUrl"
                              ? current.sourceUrl
                              : key === "license"
                                ? current.license
                                : undefined
                      }
                    />
                  </label>
                ))}
              </div>
              <label className="block text-caption text-mist">
                Páginas (imagens)
                <input
                  className={`${input} mt-1`}
                  key={`${current.slug}-${fileInputKey}`}
                  type="file"
                  accept="image/*"
                  multiple
                  required
                  onChange={(e) =>
                    setFiles(
                      Array.from(e.target.files || []).sort((a, b) =>
                        a.name.localeCompare(b.name, undefined, {
                          numeric: true,
                        }),
                      ),
                    )
                  }
                />
              </label>
              <p aria-live="polite" className="text-caption text-mist">
                {files.length} páginas selecionadas
                {files.length > 0 && `: ${files.map((f) => f.name).join(", ")}`}
              </p>
              {files[0] && previewUrl && (
                <figure className="flex items-center gap-3">
                  <img
                    className="h-24 max-w-20 object-contain"
                    src={previewUrl}
                    alt="Prévia da primeira página selecionada"
                  />
                  <figcaption className="text-caption text-mist">
                    Prévia da primeira página
                  </figcaption>
                </figure>
              )}
              <button disabled={busy || files.length === 0} className="btn-ice">
                Importar capítulo
              </button>
            </form>
          )}
          {current && (
            <section className="admin-card p-4">
              <h2 className="shelf-label">Capítulos</h2>
              <ul className="divide-y divide-hairline">
                {current.chapters.map((ch) => (
                  <li
                    key={ch.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-body-sm"
                  >
                    <span>
                      Cap. {ch.number} · {ch.title} · {ch.language} ·{" "}
                      {ch.pageCount} páginas ·{" "}
                      {ch.enabled ? "Disponível" : "Desativado"}
                    </span>
                    <button
                      className="btn-ghost"
                      disabled={busy}
                      onClick={() =>
                        availability(
                          `/admin/mangas/${encodeURIComponent(current.slug)}/chapters/${encodeURIComponent(ch.id)}/availability`,
                          !ch.enabled,
                        )
                      }
                    >
                      {ch.enabled ? "Desativar" : "Ativar"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      <div aria-live="polite" role={error ? "alert" : "status"}>
        {error && (
          <p className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
            {error}
          </p>
        )}
        {message && <p className="p-3 text-body-sm text-ice">{message}</p>}
      </div>
    </div>
  );
}
