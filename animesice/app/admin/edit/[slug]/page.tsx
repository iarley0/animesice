"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "@/runtime/navigation";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import type { AdminAnimeDetail, AdminAnimeEpisodeRow } from "@/lib/api";
import { isPrivileged } from "@/lib/role";
import { formatAliasesForTextarea, parseAliasLines } from "@/lib/anime-aliases";
import type { Genre } from "@/types";

function episodeStatus(ep: AdminAnimeEpisodeRow): "broken" | "missing" | "ok" {
  if (ep.videoBroken) return "broken";
  if (!ep.hasVideo) return "missing";
  return "ok";
}

export default function AdminEditAnimePage({ params }: { params: { slug: string } }) {
  const router = useRouter();
  const { user } = useAuth();
  const slug = params.slug;
  const [anime, setAnime] = useState<AdminAnimeDetail | null>(null);
  const [loadingAnime, setLoadingAnime] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [rating, setRating] = useState("");
  const [status, setStatus] = useState("LANCAMENTO");
  const [published, setPublished] = useState(true);
  const [ageRating, setAgeRating] = useState("A14");
  const [editorialSynopsis, setEditorialSynopsis] = useState("");
  const [editorialWhereToWatch, setEditorialWhereToWatch] = useState("");
  const [editorialDubbingInfo, setEditorialDubbingInfo] = useState("");
  const [editorialSeasonsInfo, setEditorialSeasonsInfo] = useState("");
  const [ptBrAliases, setPtBrAliases] = useState("");
  const [enAliases, setEnAliases] = useState("");

  const [genreSlugs, setGenreSlugs] = useState<string[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [onlyBroken, setOnlyBroken] = useState(false);
  const [fixingAction, setFixingAction] = useState<string | null>(null);
  const [fixMsg, setFixMsg] = useState<string | null>(null);
  const [fixErr, setFixErr] = useState<string | null>(null);

  const loadAnime = useCallback(async () => {
    if (!slug || !isPrivileged(user)) return;
    setLoadingAnime(true);
    setLoadErr(null);
    try {
      const a = await api.adminGetAnime(slug);
      setAnime(a);
      setTitle(a.title ?? "");
      setSynopsis(a.synopsis ?? "");
      setCoverImage(a.coverImage ?? "");
      setBannerImage(a.bannerImage ?? "");
      setRating(a.rating != null ? String(a.rating) : "");
      setStatus(["COMPLETO", "CONCLUIDO"].includes(a.status ?? "") ? "FINALIZADO" : (a.status ?? "LANCAMENTO"));
      setAgeRating(a.ageRating ?? "A14");
      setPublished(a.published ?? true);
      setEditorialSynopsis(a.editorialSynopsis ?? "");
      setEditorialWhereToWatch(a.editorialWhereToWatch ?? "");
      setEditorialDubbingInfo(a.editorialDubbingInfo ?? "");
      setEditorialSeasonsInfo(a.editorialSeasonsInfo ?? "");
      setPtBrAliases(formatAliasesForTextarea(a.aliases, "pt-BR"));
      setEnAliases(formatAliasesForTextarea(a.aliases, "en"));
      setGenreSlugs(a.genres?.map((g) => g.slug) ?? []);
    } catch (e) {
      setLoadErr(e instanceof ApiError ? e.message : "Erro ao carregar anime.");
    } finally {
      setLoadingAnime(false);
    }
  }, [slug, user]);

  useEffect(() => {
    void loadAnime();
  }, [loadAnime]);

  useEffect(() => {
    api
      .adminListGenres()
      .then(setGenres)
      .catch(() => {});
  }, []);

  const health = useMemo(() => {
    const eps = anime?.episodes ?? [];
    let ok = 0;
    let broken = 0;
    let missing = 0;
    for (const ep of eps) {
      const s = episodeStatus(ep);
      if (s === "ok") ok += 1;
      else if (s === "broken") broken += 1;
      else missing += 1;
    }
    return { total: eps.length, ok, broken, missing };
  }, [anime]);

  const filteredEpisodes = useMemo(() => {
    const eps = anime?.episodes ?? [];
    if (!onlyBroken) return eps;
    return eps.filter((ep) => episodeStatus(ep) !== "ok");
  }, [anime, onlyBroken]);

  async function triggerFix(
    key: string,
    payload: { mode?: "scan" | "repair" | "both"; episodeNumber?: number; season?: number },
    successText: (res: { scanQueued: boolean; repairEnqueued: number }) => string,
  ) {
    if (!slug) return;
    setFixingAction(key);
    setFixMsg(null);
    setFixErr(null);
    try {
      const res = await api.watchtowerFixAnime(slug, payload);
      setFixMsg(successText(res));
      await loadAnime();
    } catch (e) {
      setFixErr(e instanceof ApiError ? e.message : "Erro ao enfileirar ação urgente.");
    } finally {
      setFixingAction(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slug) return;
    setError(null);
    setSaved(false);

    setSaving(true);
    try {
      await api.adminUpdateAnime(slug, {
        title: title.trim() || undefined,
        synopsis: synopsis || null,
        coverImage: coverImage || null,
        bannerImage: bannerImage || null,
        rating: rating ? Number(rating) : null,
        status,
        ageRating,
        published,
        editorialSynopsis: editorialSynopsis || null,
        editorialWhereToWatch: editorialWhereToWatch || null,
        editorialDubbingInfo: editorialDubbingInfo || null,
        editorialSeasonsInfo: editorialSeasonsInfo || null,
        genreSlugs,
        aliases: parseAliasLines(ptBrAliases, enAliases),
      });
      await api.revalidateAdminCache(slug);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao salvar anime.");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!slug || !anime) return;
    if (!window.confirm(`Deletar "${anime.title}"? Esta ação é irreversível.`)) return;
    setSaving(true);
    try {
      await api.adminDeleteAnime(slug);
      await api.revalidateAdminCache(slug);
      router.push("/admin");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao deletar anime.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto px-4 py-6" style={{ maxWidth: 960 }}>
      <p className="mb-4">
        <Link href="/admin" className="text-body-sm text-mist transition-colors hover:text-ice">
          ← Painel
        </Link>
      </p>
      <h1 className="font-display text-display-xl text-snow">Editar anime</h1>
      {anime && (
        <p className="mt-1 text-body-sm text-mist">
          <strong className="text-snow">{anime.title}</strong> <code className="text-mist">/{anime.slug}</code>
          <br />
          <Link href={`/animes/${anime.slug}`} className="text-ice transition-colors hover:opacity-70">
            ver no site
          </Link>
        </p>
      )}

      {loadingAnime ? (
        <p className="mt-4 text-body-sm text-mist">Carregando...</p>
      ) : loadErr ? (
        <p className="mt-4 text-body-sm text-signal">{loadErr}</p>
      ) : (
        <>
          {anime && (
            <section className="mt-6 space-y-4">
              {/* Painel de saúde */}
              <div className="admin-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono text-caption uppercase tracking-wider text-ice">Saúde do anime</h2>
                    {anime.catalogUnpublished && (
                      <span className="badge badge-signal">Despublicado pelo catálogo</span>
                    )}
                    {!anime.published && !anime.catalogUnpublished && (
                      <span className="badge badge-signal">Oculto no site</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        triggerFix("scan", { mode: "scan" }, () => "Re-escaneamento de catálogo enfileirado com urgência.")
                      }
                      disabled={fixingAction !== null}
                      className="btn-ghost text-caption"
                    >
                      {fixingAction === "scan" ? "Enfileirando..." : "Re-escanear catálogo agora"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerFix(
                          "repair",
                          { mode: "repair" },
                          (res) => `${res.repairEnqueued} episódio(s) enfileirado(s) para reparo urgente.`,
                        )
                      }
                      disabled={fixingAction !== null}
                      className="btn-ice text-caption"
                    >
                      {fixingAction === "repair" ? "Enfileirando..." : "Reparar quebrados agora"}
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="admin-stat">
                    <p className="font-mono text-caption uppercase tracking-wider text-mist">Eps OK</p>
                    <p className="mt-1 font-display text-display-md tabular-nums text-ice">{health.ok}</p>
                  </div>
                  <div className="admin-stat">
                    <p className="font-mono text-caption uppercase tracking-wider text-mist">Quebrados</p>
                    <p className={`mt-1 font-display text-display-md tabular-nums ${health.broken > 0 ? "text-signal" : "text-snow"}`}>
                      {health.broken}
                    </p>
                  </div>
                  <div className="admin-stat">
                    <p className="font-mono text-caption uppercase tracking-wider text-mist">Sem vídeo</p>
                    <p className={`mt-1 font-display text-display-md tabular-nums ${health.missing > 0 ? "text-signal" : "text-snow"}`}>
                      {health.missing}
                    </p>
                  </div>
                  <div className="admin-stat">
                    <p className="font-mono text-caption uppercase tracking-wider text-mist">Fontes mapeadas</p>
                    <p className="mt-1 font-display text-display-md tabular-nums text-snow">
                      {anime.sourceMappings?.length ?? 0}
                    </p>
                  </div>
                </div>

                {fixErr && (
                  <p role="alert" className="mt-3 border border-signal/40 bg-signal/10 p-2.5 text-caption text-signal">
                    {fixErr}
                  </p>
                )}
                {fixMsg && (
                  <p role="status" className="mt-3 border border-ice/40 bg-ice/10 p-2.5 text-caption text-ice">
                    {fixMsg}
                  </p>
                )}

                {!!anime.sourceMappings?.length && (
                  <div className="mt-4">
                    <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Fontes mapeadas</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {anime.sourceMappings.map((src) => (
                        <a
                          key={src.id}
                          href={src.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="border border-hairline bg-panel/40 px-2.5 py-1 text-caption text-mist transition-colors hover:border-ice/60 hover:text-ice"
                          title={src.lastError ?? src.externalUrl}
                        >
                          <span className="font-mono text-snow">{src.sourceId}</span>
                          {src.lastError ? <span className="ml-1.5 text-signal">!</span> : null}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {!!anime.recentJobs?.length && (
                  <div className="mt-4">
                    <h3 className="font-mono text-caption uppercase tracking-wider text-mist">Jobs recentes</h3>
                    <div className="mt-2 max-h-48 overflow-y-auto border border-hairline">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Tipo</th>
                            <th>Status</th>
                            <th>Tentativas</th>
                            <th>Erro</th>
                            <th>Atualizado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {anime.recentJobs.map((job) => (
                            <tr key={job.id}>
                              <td><code className="text-caption text-mist">{job.type}</code></td>
                              <td>
                                <span className={job.status === "DEAD" || job.status === "FAILED" ? "badge badge-signal" : "badge badge-ice"}>
                                  {job.status}
                                </span>
                              </td>
                              <td className="tabular-nums text-caption text-mist">{job.attempts}/{job.maxAttempts}</td>
                              <td className="max-w-xs break-words text-caption text-signal">{job.lastError ?? "—"}</td>
                              <td className="whitespace-nowrap text-caption text-mist">
                                {new Date(job.updatedAt).toLocaleString("pt-BR")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Lista de episódios */}
              <div className="admin-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="font-mono text-caption uppercase tracking-wider text-ice">
                      Episódios ({health.total})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setOnlyBroken((prev) => !prev)}
                      aria-pressed={onlyBroken}
                      className={onlyBroken ? "btn-ice text-caption" : "btn-ghost text-caption"}
                    >
                      Só quebrados ({health.broken + health.missing})
                    </button>
                  </div>
                  <Link href={`/admin/create-episode/${slug}`} className="btn-ghost text-caption">
                    + Criar episódio
                  </Link>
                </div>

                {filteredEpisodes.length === 0 ? (
                  <p className="mt-3 text-body-sm text-mist">
                    {onlyBroken ? "Nenhum episódio quebrado ou sem vídeo." : "Sem episódios cadastrados."}
                  </p>
                ) : (
                  <div className="mt-3 max-h-96 overflow-y-auto border border-hairline">
                    <table className="admin-table admin-table-responsive">
                      <thead>
                        <tr>
                          <th>Episódio</th>
                          <th>Status</th>
                          <th>Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredEpisodes.map((ep) => {
                          const state = episodeStatus(ep);
                          const actionKey = `ep-${ep.season}-${ep.number}`;
                          return (
                            <tr key={`${ep.season}-${ep.number}`}>
                              <td data-label="Episódio" className="text-body-sm text-snow">
                                <span className="font-mono">T{ep.season} · EP {ep.number}</span>
                                {ep.title ? <span className="ml-2 text-caption text-mist">{ep.title}</span> : null}
                              </td>
                              <td data-label="Status">
                                {state === "broken" ? (
                                  <span className="badge badge-signal">Quebrado</span>
                                ) : state === "missing" ? (
                                  <span className="badge badge-signal">Sem vídeo</span>
                                ) : (
                                  <span className="badge badge-ice">OK</span>
                                )}
                              </td>
                              <td data-label="Ações">
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      triggerFix(
                                        actionKey,
                                        { mode: "repair", season: ep.season, episodeNumber: ep.number },
                                        () => `T${ep.season} · EP ${ep.number} enfileirado para re-extração urgente.`,
                                      )
                                    }
                                    disabled={fixingAction !== null}
                                    className="admin-tab"
                                    aria-label={`Re-extrair temporada ${ep.season} episódio ${ep.number}`}
                                  >
                                    {fixingAction === actionKey ? "..." : "Re-extrair"}
                                  </button>
                                  <Link
                                    href={`/admin/episode/${slug}/${ep.number}?season=${ep.season}`}
                                    className="admin-tab"
                                    aria-label={`Editar temporada ${ep.season} episódio ${ep.number}`}
                                  >
                                    Editar
                                  </Link>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          <form onSubmit={submit} className="mt-8 space-y-4">
            <label className="block">
              <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Título</span>
              <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </label>

            <label className="block">
              <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Sinopse</span>
              <textarea className="field min-h-[80px]" value={synopsis} onChange={(e) => setSynopsis(e.target.value)} />
            </label>

            <label className="block">
              <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Capa (URL)</span>
              <input className="field" value={coverImage} onChange={(e) => setCoverImage(e.target.value)} placeholder="https://.../cover.jpg" />
              {coverImage && (
                <div className="mt-2 flex items-center gap-3 border border-hairline bg-panel/40 p-2">
                  <img
                    src={coverImage}
                    alt="Prévia da capa"
                    className="h-20 w-14 border border-hairline object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <span className="text-caption text-mist">Prévia da capa</span>
                </div>
              )}
            </label>

            <label className="block">
              <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Banner (URL)</span>
              <input className="field" value={bannerImage} onChange={(e) => setBannerImage(e.target.value)} placeholder="https://.../banner.jpg" />
              {bannerImage && (
                <div className="mt-2 flex items-center gap-3 border border-hairline bg-panel/40 p-2">
                  <img
                    src={bannerImage}
                    alt="Prévia do banner"
                    className="h-14 w-28 border border-hairline object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <span className="text-caption text-mist">Prévia do banner</span>
                </div>
              )}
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

            <label className="block">
              <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Rating (0-10)</span>
              <input className="field" value={rating} onChange={(e) => setRating(e.target.value)} placeholder="ex: 8.5" inputMode="decimal" />
            </label>

            <label className="flex items-center gap-2 text-body-sm text-snow">
              <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="h-4 w-4 accent-ice" />
              Publicado
              <span className="text-mist">{published ? "(visível no site)" : "(desabilitado — oculto do site)"}</span>
            </label>

            {genres.length > 0 && (
              <div>
                <span className="mb-2 block font-sans text-caption uppercase tracking-wider text-mist">Gêneros</span>
                <div className="flex flex-wrap gap-2">
                  {genres.map((g) => {
                    const active = genreSlugs.includes(g.slug);
                    return (
                      <button
                        key={g.slug}
                        type="button"
                        onClick={() => {
                          setGenreSlugs((prev) => (active ? prev.filter((s) => s !== g.slug) : [...prev, g.slug]));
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
                  placeholder="Ex: Ataque dos Titãs"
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
                  placeholder="Ex: Attack on Titan"
                />
              </label>
            </fieldset>

            <fieldset className="space-y-4 border border-hairline bg-panel/30 p-4">
              <legend className="px-2 font-sans text-caption uppercase tracking-wider text-ice">Campos editoriais (CMS)</legend>

              <label className="block">
                <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Sinopse editorial</span>
                <textarea className="field min-h-[80px]" value={editorialSynopsis} onChange={(e) => setEditorialSynopsis(e.target.value)} placeholder="Sobrescreve a sinopse automática quando preenchido" />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Onde assistir (custom)</span>
                <input className="field" value={editorialWhereToWatch} onChange={(e) => setEditorialWhereToWatch(e.target.value)} placeholder="Default: Assista no AnimesIce" />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Info de dublagem (custom)</span>
                <input className="field" value={editorialDubbingInfo} onChange={(e) => setEditorialDubbingInfo(e.target.value)} placeholder="Ex: Dublagem brasileira pelo estúdio X" />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">Info de temporadas (custom)</span>
                <input className="field" value={editorialSeasonsInfo} onChange={(e) => setEditorialSeasonsInfo(e.target.value)} placeholder="Ex: 2 temporadas, 24 episódios no total" />
              </label>
            </fieldset>

            {error && (
              <p role="alert" className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
                {error}
              </p>
            )}
            {saved && <p className="border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice">Alterações salvas.</p>}

            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={saving} className="btn-ice">
                {saving ? "Salvando..." : "Salvar alterações"}
              </button>
              <button type="button" onClick={onDelete} disabled={saving} className="btn-ghost text-signal">
                Deletar anime
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
