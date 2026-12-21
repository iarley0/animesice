"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import { isPrivileged } from "@/lib/role";
import { slugify } from "@/lib/slug";
import { animeAudioLabelFromTitle } from "@/lib/anime-audio";
import { parseAliasLines } from "@/lib/anime-aliases";
import type { Anime, Genre } from "@/types";

export default function AdminCreateAnimePage() {
  const { user } = useAuth();

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [synopsis, setSynopsis] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [rating, setRating] = useState("");
  const [status, setStatus] = useState("LANCAMENTO");
  const [ageRating, setAgeRating] = useState("A14");
  const [ptBrAliases, setPtBrAliases] = useState("");
  const [enAliases, setEnAliases] = useState("");
  const [genreSlugs, setGenreSlugs] = useState<string[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Anime | null>(null);

  useEffect(() => {
    if (!isPrivileged(user)) return;
    api
      .adminListGenres()
      .then(setGenres)
      .catch(() => {});
  }, [user]);

  const computedSlug = slugTouched ? slug : slugify(title);
  const genreSlugSet = new Set(genreSlugs);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!title.trim()) {
      setError("Título é obrigatório.");
      return;
    }
    if (!computedSlug.trim()) {
      setError("Slug não pode ser vazio.");
      return;
    }

    setSubmitting(true);
    try {
      const parsedAliases = parseAliasLines(ptBrAliases, enAliases);
      const anime = await api.adminCreateAnime({
        slug: computedSlug,
        title: title.trim(),
        synopsis: synopsis || undefined,
        coverImage: coverImage || undefined,
        bannerImage: bannerImage || undefined,
        rating: rating ? Number(rating) : undefined,
        status,
        ageRating,
        genreSlugs: genreSlugs.length ? genreSlugs : undefined,
        aliases: parsedAliases.length ? parsedAliases : undefined,
      });
      await api.revalidateAdminCache(anime.slug);
      setResult(anime);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao criar anime.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto px-4 py-6" style={{ maxWidth: 720 }}>
      <p className="mb-4">
        <Link href="/admin" className="text-body-sm text-mist transition-colors hover:text-ice">
          ← Painel
        </Link>
      </p>
      <h1 className="font-display text-display-xl text-snow">Criar anime manual</h1>
      <p className="mt-2 text-body-sm text-mist">
        Cadastro manual de anime. Para metadados automáticos (capa, sinopse, gêneros), use a{" "}
        <Link href="/admin/import" className="text-ice transition-colors hover:opacity-70">
          importação do AniList
        </Link>
        .
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block">
          <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Título *</span>
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ex: Sousou no Frieren" required />
        </label>

        <label className="block">
          <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Slug (URL)</span>
          <input
            className="field"
            value={computedSlug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugTouched(true);
            }}
            placeholder="gerado automaticamente do título"
          />
          <span className="mt-1 block text-caption text-mist">Identificador único na URL. Auto-gerado do título; editável se necessário.</span>
        </label>

        <label className="block">
          <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Sinopse</span>
          <textarea className="field min-h-[80px]" value={synopsis} onChange={(e) => setSynopsis(e.target.value)} placeholder="Descrição do anime..." />
        </label>

        <label className="block">
          <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Capa (URL da imagem)</span>
          <input className="field" value={coverImage} onChange={(e) => setCoverImage(e.target.value)} placeholder="https://.../cover.jpg" />
        </label>

        <label className="block">
          <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Banner (URL da imagem)</span>
          <input className="field" value={bannerImage} onChange={(e) => setBannerImage(e.target.value)} placeholder="https://.../banner.jpg" />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Status</span>
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="LANCAMENTO">Lançamento</option>
              <option value="FINALIZADO">Finalizado</option>
              <option value="EM_BREVE">Em breve</option>
              <option value="PAUSADO">Pausado</option>
            </select>
          </label>

          <div className="border border-hairline bg-panel p-3">
            <span className="block font-sans text-caption uppercase tracking-wider text-mist">Áudio detectado</span>
            <strong className="mt-1 block text-body-sm text-snow">{animeAudioLabelFromTitle(title)}</strong>
            <span className="mt-1 block text-caption text-mist">Inclua “Dublado” no título para cadastrar essa versão.</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Rating (0-10)</span>
            <input className="field" value={rating} onChange={(e) => setRating(e.target.value)} placeholder="ex: 8.5" inputMode="decimal" />
          </label>

          <label className="block">
            <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Classificação etária</span>
            <select className="field" value={ageRating} onChange={(e) => setAgeRating(e.target.value)}>
              <option value="A10">A10</option>
              <option value="A14">A14</option>
              <option value="A16">A16</option>
              <option value="A18">A18</option>
            </select>
          </label>
        </div>

        <fieldset className="space-y-4 border border-hairline bg-panel/30 p-4">
          <legend className="px-2 font-sans text-caption uppercase tracking-wider text-ice">
            Títulos alternativos por idioma
          </legend>

          <label className="block">
            <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
              Português (pt-BR) — manual (um por linha)
            </span>
            <textarea
              className="field min-h-[72px]"
              value={ptBrAliases}
              onChange={(e) => setPtBrAliases(e.target.value)}
              placeholder="Ex: Frieren e a Jornada para o Além"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
              Inglês (en) (um por linha)
            </span>
            <textarea
              className="field min-h-[72px]"
              value={enAliases}
              onChange={(e) => setEnAliases(e.target.value)}
              placeholder="Ex: Frieren: Beyond Journey's End"
            />
          </label>
        </fieldset>

        {genres.length > 0 && (
          <div>
            <span className="mb-2 block font-sans text-caption uppercase tracking-wider text-mist">Gêneros</span>
            <div className="flex flex-wrap gap-2">
              {genres.map((g) => {
                const active = genreSlugSet.has(g.slug);
                return (
                  <button
                    key={g.slug}
                    type="button"
                    onClick={() => {
                      setGenreSlugs((prev) => {
                        const next = new Set(prev);
                        if (next.has(g.slug)) next.delete(g.slug);
                        else next.add(g.slug);
                        return [...next];
                      });
                    }}
                    className={active ? "btn-ice text-caption" : "btn-ghost text-caption"}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
            <span className="mt-1 block text-caption text-mist">{genreSlugs.length} selecionado(s)</span>
          </div>
        )}

        {error && (
          <p role="alert" className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
            {error}
          </p>
        )}

        <button type="submit" disabled={submitting} className="btn-ice">
          {submitting ? "Criando..." : "Criar anime"}
        </button>
      </form>

      {result && (
        <div className="mt-6 border border-hairline bg-panel p-4">
          <p className="text-body-sm text-ice">Anime criado com sucesso!</p>
          <p className="mt-1 text-body text-snow">
            <strong>{result.title}</strong> <code className="text-mist">/{result.slug}</code>
          </p>
          <p className="mt-2 flex gap-3 text-body-sm">
            <Link href={`/animes/${result.slug}`} className="text-ice transition-colors hover:opacity-70">
              ver no site
            </Link>
            <span className="text-hairline">·</span>
            <Link href={`/admin/episode/${result.slug}/1`} className="text-ice transition-colors hover:opacity-70">
              editar ep 1
            </Link>
            <span className="text-hairline">·</span>
            <Link href={`/admin/create-episode/${result.slug}`} className="text-ice transition-colors hover:opacity-70">
              criar episódio
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
