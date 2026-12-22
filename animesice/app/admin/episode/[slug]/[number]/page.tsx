"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "@/runtime/navigation";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import { isPrivileged } from "@/lib/role";
import { FieldLabel, Hint } from "@/components/admin/Field";
import { ScrapeImportPanel } from "@/components/admin/ScrapeImportPanel";
import { DeleteZone } from "@/components/admin/DeleteZone";
import type { Episode, Anime } from "@/types";

export default function AdminEditEpisodePage({
  params,
}: {
  params: { slug: string; number: string };
}) {
  const { user } = useAuth();
  const router = useRouter();
  const slug = params.slug;
  const number = Number(params.number);
  const season = Number(useSearchParams().get("season") ?? 1);
  const valid = [number, season].every((n) => Number.isInteger(n) && n > 0 && n <= 2147483647);

  const [episode, setEpisode] = useState<(Episode & { anime: Anime }) | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [embedUrl, setEmbedUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!slug || !valid || !isPrivileged(user)) return;
    let active = true;
    setEpisode(null);
    setError(null);
    setSaved(false);
    setLoading(true);
    api
      .adminGetEpisode(slug, number, season)
      .then((ep) => {
        if (!active) return;
        setEpisode(ep);
        setVideoUrl(ep.videoUrl ?? "");
        setThumbnailUrl(ep.thumbnailUrl ?? "");
        setTitle(ep.title ?? "");
        setDuration(ep.duration ?? "");
        setEmbedUrl(ep.embedUrl ?? "");
      })
      .catch((e) => {
        if (active) setError(e instanceof ApiError ? e.message : "Erro ao carregar episódio.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug, number, season, user, valid]);

  if (!valid) return <p role="alert">Temporada ou episódio inválido.</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!episode) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await api.adminUpdateEpisode(slug, number, {
        title: title || null,
        videoUrl: videoUrl || null,
        thumbnailUrl: thumbnailUrl || null,
        duration: duration || null,
        embedUrl: embedUrl || null,
      }, season);
      await api.revalidateAdminCache(slug);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto px-4 py-6" style={{ maxWidth: 720 }}>
      <p className="mb-4">
        <Link href="/admin" className="text-body-sm text-mist transition-colors hover:text-ice">
          ← Painel
        </Link>
      </p>
        <h1 className="font-display text-display-xl text-snow">Editar episódio</h1>
        {episode && (
          <p className="mt-1 text-body-sm text-mist">
            {episode.anime.title} — T{episode.season} · EP {episode.number}
            <br />
            <Link href={`/animes/${slug}`} className="text-ice transition-colors hover:opacity-70">
              ver no site
            </Link>
          </p>
        )}

        {loading ? (
          <p className="mt-4 text-body-sm text-mist">Carregando...</p>
        ) : error && !episode ? (
          <p className="mt-4 text-body-sm text-signal">{error}</p>
        ) : (
          <form onSubmit={save} className="mt-6 space-y-5">
            <label className="block">
              <FieldLabel>URL do vídeo (.mp4 / .m3u8 legítimo)</FieldLabel>
              <input
                className="field"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://...seu-arquivo.mp4"
              />
              <Hint>
                Servido via proxy do backend (suporta seek). Preencha só este
                campo para habilitar o player.
              </Hint>
            </label>

            <label className="block">
              <FieldLabel>URL de embed (iframe externo)</FieldLabel>
              <input
                className="field"
                value={embedUrl}
                onChange={(e) => setEmbedUrl(e.target.value)}
                placeholder="https://player.externo/embed/... ou proxy interno"
              />
              <Hint>
                Se preenchido, o player usa este iframe em vez do vídeo via proxy.
              </Hint>
            </label>

            <ScrapeImportPanel
              onUseVideo={setVideoUrl}
              onUseIframe={setEmbedUrl}
            />

            <label className="block">
              <FieldLabel>Thumbnail (URL)</FieldLabel>
              <input
                className="field"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="https://.../thumb.jpg"
              />
            </label>

            <label className="block">
              <FieldLabel>Título</FieldLabel>
              <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>

            <label className="block">
              <FieldLabel>Duração</FieldLabel>
              <input
                className="field"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="24 min"
              />
            </label>

            {error && (
              <p className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">{error}</p>
            )}
            {saved && (
              <p className="border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice">Alterações salvas.</p>
            )}

            <button type="submit" disabled={saving} className="btn-ice">
              {saving ? "Salvando..." : "Salvar alterações"}
            </button>

            {episode && (
              <DeleteZone
                slug={slug}
                number={number}
                season={season}
                animeTitle={episode.anime.title}
                onDeleted={() => router.push(`/admin/edit/${slug}`)}
              />
            )}
          </form>
        )}
    </div>
  );
}
