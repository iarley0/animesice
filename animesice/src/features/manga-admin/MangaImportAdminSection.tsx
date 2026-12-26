"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "@/runtime/link";
import { request } from "@/lib/api";

const input =
  "min-h-11 w-full border border-hairline bg-ink px-3 py-2 text-body-sm text-snow placeholder:text-mist/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/70";

type ImportSource = {
  id: string;
  slug: string;
  title: string;
  synopsis: string;
  coverUrl: string | null;
  sourceLabel: string | null;
  pageUrlTemplate: string;
  pageStart: number;
  pageCount: number;
  zeroPad: number;
  pagesPerChapter: number;
  chapterTitle: string;
  language: string;
  enabled: boolean;
  lastImportedAt: string | null;
  lastError: string | null;
};

const emptyForm = () => ({
  slug: "",
  title: "",
  synopsis: "",
  coverUrl: "",
  sourceLabel: "",
  pageUrlTemplate: "",
  pageStart: "1",
  pageCount: "100",
  zeroPad: "0",
  pagesPerChapter: "50",
  chapterTitle: "Capítulo",
  language: "pt-BR",
});

function parseArchiveId(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  const match = raw.match(
    /archive\.org\/(?:details|download|metadata)\/([^/?#]+)/i,
  );
  const id = match ? match[1] : raw;
  try {
    return decodeURIComponent(id).trim() || null;
  } catch {
    return id.trim() || null;
  }
}

function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function MangaImportAdminSection() {
  const [items, setItems] = useState<ImportSource[]>([]);
  const [selected, setSelected] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [archiveRef, setArchiveRef] = useState("");
  const [generating, setGenerating] = useState(false);

  const current = items.find((item) => item.id === selected);

  async function refresh() {
    const data = await request<ImportSource[]>("/admin/mangas/imports");
    setItems(data);
  }

  useEffect(() => {
    refresh().catch((e: Error) =>
      setError(e.message || "Falha ao carregar importações."),
    );
  }, []);

  function startNew() {
    setSelected("");
    setForm(emptyForm());
    setArchiveRef("");
    setError("");
    setMessage("");
  }

  function selectItem(item: ImportSource) {
    setSelected(item.id);
    setForm({
      slug: item.slug,
      title: item.title,
      synopsis: item.synopsis,
      coverUrl: item.coverUrl || "",
      sourceLabel: item.sourceLabel || "",
      pageUrlTemplate: item.pageUrlTemplate,
      pageStart: String(item.pageStart),
      pageCount: String(item.pageCount),
      zeroPad: String(item.zeroPad),
      pagesPerChapter: String(item.pagesPerChapter),
      chapterTitle: item.chapterTitle,
      language: item.language,
    });
    setError("");
    setMessage("");
  }

  async function generateFromArchive() {
    const id = parseArchiveId(archiveRef);
    if (!id) {
      setError("Informe um link ou ID do archive.org.");
      return;
    }
    setGenerating(true);
    setError("");
    setMessage("");
    try {
      const metaRes = await fetch(
        `https://archive.org/metadata/${encodeURIComponent(id)}`,
      );
      if (!metaRes.ok) {
        throw new Error("Não foi possível ler os metadados do archive.org.");
      }
      const meta = (await metaRes.json()) as {
        d1?: string;
        d2?: string;
        dir?: string;
        server?: string;
        files?: Array<{ name?: string }>;
      };
      const server = meta.d2 || meta.d1 || meta.server;
      const dir = meta.dir;
      const files = Array.isArray(meta.files) ? meta.files : [];
      const jp2 = files.find((file) =>
        String(file.name || "").toLowerCase().endsWith("_jp2.zip"),
      );
      const scandata = files.find((file) =>
        String(file.name || "").toLowerCase().endsWith("_scandata.xml"),
      );
      if (!server || !dir || !jp2?.name) {
        throw new Error(
          "Item sem JP2 do BookReader (servidor/dir/zip não encontrados).",
        );
      }

      let pageCount = "";
      if (scandata?.name) {
        const scanRes = await fetch(
          `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(scandata.name)}`,
        );
        if (scanRes.ok) {
          const xml = await scanRes.text();
          const countMatch = xml.match(/<leafCount>(\d+)<\/leafCount>/);
          if (countMatch) pageCount = countMatch[1];
        }
      }

      const jp2Name = jp2.name;
      const jp2Folder = jp2Name.replace(/\.zip$/i, "");
      const prefix = jp2Folder.replace(/_jp2$/i, "");
      const zipParam = `${dir}/${jp2Name}`;
      const fileParam = `${jp2Folder}/${prefix}_{{page}}.jp2`;
      const template = `https://${server}/BookReader/BookReaderImages.php?zip=${encodePath(zipParam)}&file=${encodePath(fileParam)}&id=${encodeURIComponent(id)}&scale=1&rotate=0`;

      setForm((old) => ({
        ...old,
        slug: old.slug.trim() || id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        sourceLabel: old.sourceLabel.trim() || "Archive.org",
        pageUrlTemplate: template,
        pageStart: "0",
        pageCount: pageCount || old.pageCount,
        zeroPad: "4",
      }));
      setMessage(
        pageCount
          ? `Template gerado do archive.org (${pageCount} páginas). Confira antes de salvar.`
          : "Template gerado do archive.org; confirme a quantidade de páginas antes de salvar.",
      );
    } catch (e) {
      setError((e as Error).message || "Falha ao gerar template do archive.org.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...(current
          ? {}
          : { slug: form.slug.trim(), language: form.language.trim() }),
        title: form.title.trim(),
        synopsis: form.synopsis.trim(),
        coverUrl: form.coverUrl.trim() || null,
        sourceLabel: form.sourceLabel.trim() || null,
        pageUrlTemplate: form.pageUrlTemplate.trim(),
        pageStart: Number(form.pageStart),
        pageCount: Number(form.pageCount),
        zeroPad: Number(form.zeroPad),
        pagesPerChapter: Number(form.pagesPerChapter),
        chapterTitle: form.chapterTitle.trim(),
      };
      const saved = await request<ImportSource>(
        `/admin/mangas/imports${current ? `/${encodeURIComponent(current.id)}` : ""}`,
        { method: current ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      await refresh();
      setSelected(saved.id);
      setMessage(
        current
          ? "Receita atualizada."
          : "Receita criada; a importação das páginas foi iniciada.",
      );
    } catch (e) {
      setError((e as Error).message || "Não foi possível salvar a receita.");
    } finally {
      setBusy(false);
    }
  }

  async function runImport(item: ImportSource) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await request<{
        chapters: number;
        pages: number;
        error: string | null;
      }>(`/admin/mangas/imports/${encodeURIComponent(item.id)}/run`, {
        method: "POST",
      });
      await refresh();
      if (result.error) {
        setError(`Importação interrompida: ${result.error}`);
      } else {
        setMessage(
          `${result.pages} páginas importadas em ${result.chapters} capítulo(s).`,
        );
      }
    } catch (e) {
      setError((e as Error).message || "Falha ao importar páginas.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAvailability(item: ImportSource) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request<ImportSource>(
        `/admin/mangas/imports/${encodeURIComponent(item.id)}/availability`,
        { method: "PATCH", body: JSON.stringify({ enabled: !item.enabled }) },
      );
      await refresh();
      setMessage(!item.enabled ? "Receita ativada." : "Receita desativada.");
    } catch (e) {
      setError((e as Error).message || "Falha ao atualizar disponibilidade.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: ImportSource) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Remover a receita "${item.title}"? O título já importado permanece no catálogo.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(`/admin/mangas/imports/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      if (selected === item.id) startNew();
      await refresh();
      setMessage("Receita removida.");
    } catch (e) {
      setError((e as Error).message || "Falha ao remover receita.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="admin-manga-imports-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="shelf-label">Catálogo de mangás</p>
          <h1
            id="admin-manga-imports-heading"
            className="font-display text-display-xl text-snow"
          >
            Importações de páginas
          </h1>
          <p className="font-sans text-caption text-mist">
            Cadastre uma fonte de imagens HTTPS com o marcador {"{{page}}"}. As
            páginas viram capítulos nativos e são lidas no leitor do site, com
            capa configurável em Mangás.
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost min-h-11"
          onClick={startNew}
          disabled={busy}
        >
          Nova importação
        </button>
      </div>

      {error && <p className="text-body-sm text-signal">{error}</p>}
      {message && <p className="text-body-sm text-ice">{message}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-2">
          {items.length === 0 ? (
            <p className="border border-hairline bg-ink p-3 text-body-sm text-mist">
              Nenhuma importação cadastrada.
            </p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-3 border p-3 ${
                    selected === item.id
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
                      {item.slug} · {item.pageCount} páginas ·{" "}
                      {item.enabled ? "Ativa" : "Desativada"}
                    </p>
                    {item.lastError && (
                      <p className="truncate text-caption text-signal">
                        {item.lastError}
                      </p>
                    )}
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/mangas/${encodeURIComponent(item.slug)}`}
                      className="btn-ghost min-h-9 px-2 text-caption"
                    >
                      Catálogo
                    </Link>
                    <button
                      type="button"
                      className="btn-ghost min-h-9 px-2 text-caption"
                      disabled={busy}
                      onClick={() => void runImport(item)}
                    >
                      Importar páginas
                    </button>
                    <button
                      type="button"
                      className="btn-ghost min-h-9 px-2 text-caption"
                      disabled={busy}
                      onClick={() => void toggleAvailability(item)}
                    >
                      {item.enabled ? "Desativar" : "Ativar"}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost min-h-9 px-2 text-caption text-signal"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
                    >
                      Remover
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form
          onSubmit={handleSave}
          className="admin-card grid gap-3 p-4 sm:grid-cols-2"
        >
          <h2 className="shelf-label sm:col-span-2">
            {current ? "Editar receita" : "Nova receita"}
          </h2>
          <label className="text-caption text-mist sm:col-span-2">
            Converter link do archive.org (opcional)
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <input
                className={input}
                value={archiveRef}
                placeholder="https://archive.org/details/... ou ID do item"
                onChange={(e) => setArchiveRef(e.target.value)}
              />
              <button
                type="button"
                className="btn-ghost min-h-11 shrink-0"
                disabled={busy || generating}
                onClick={() => void generateFromArchive()}
              >
                {generating ? "Gerando..." : "Gerar template"}
              </button>
            </div>
            <span className="mt-1 block text-caption text-mist/80">
              Preenche template, início/quantidade e zeros pelo BookReader (JP2).
              Confira antes de salvar.
            </span>
          </label>
          {(
            [
              ["slug", "Slug da obra"],
              ["title", "Título"],
              ["coverUrl", "URL da capa (opcional)"],
              ["sourceLabel", "Rótulo da fonte (opcional)"],
              ["pageUrlTemplate", "Template HTTPS das páginas ({{page}})"],
              ["chapterTitle", "Título base do capítulo"],
              ["pageStart", "Primeira página"],
              ["pageCount", "Quantidade de páginas"],
              ["zeroPad", "Zeros à esquerda"],
              ["pagesPerChapter", "Páginas por capítulo"],
              ["language", "Idioma"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className={`text-caption text-mist ${
                key === "pageUrlTemplate" || key === "coverUrl"
                  ? "sm:col-span-2"
                  : ""
              }`}
            >
              {label}
              <input
                required={!["coverUrl", "sourceLabel"].includes(key)}
                className={input}
                value={form[key]}
                disabled={(key === "slug" || key === "language") && !!current}
                onChange={(e) =>
                  setForm((old) => ({ ...old, [key]: e.target.value }))
                }
              />
            </label>
          ))}
          <label className="text-caption text-mist sm:col-span-2">
            Sinopse
            <textarea
              className={input}
              rows={3}
              value={form.synopsis}
              onChange={(e) =>
                setForm((old) => ({ ...old, synopsis: e.target.value }))
              }
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button disabled={busy} className="btn-ice">
              Salvar receita
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
