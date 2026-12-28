"use client";

import { useState } from "react";
import Link from "@/runtime/link";
import { api, ApiError, type RoomInfo } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { buildRoomShareUrl } from "@/lib/watch2gether";

interface CreateRoomButtonProps {
  animeSlug: string;
  episodeNumber: number;
}

export function CreateRoomButton({
  animeSlug,
  episodeNumber,
}: CreateRoomButtonProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCreate() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.createRoom({ animeSlug, episodeNumber });
      setRoom(res);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Erro ao criar sala.",
      );
    } finally {
      setLoading(false);
    }
  }

  function copyLink() {
    if (!room) return;
    const link = buildRoomShareUrl(window.location.origin, room.slug, room.inviteToken);
    navigator.clipboard
      ?.writeText(link)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        setError("Não foi possível copiar o link automaticamente.");
      });
  }

  if (!user) {
    return (
      <p className="mt-4 text-body-sm text-mist">
        <Link href="/entrar" className="text-ice underline">
          Entre
        </Link>{" "}
        para criar uma sala de watch party.
      </p>
    );
  }

  if (room) {
    const link = buildRoomShareUrl(window.location.origin, room.slug, room.inviteToken);
    const relativeHref = room.inviteToken
      ? `/sala/${encodeURIComponent(room.slug)}?invite=${encodeURIComponent(room.inviteToken)}`
      : `/sala/${encodeURIComponent(room.slug)}`;
    return (
      <div className="mt-4 border border-hairline bg-panel p-4">
        <p className="font-mono text-body-sm font-semibold text-ice">
          Sala criada!
        </p>
        <p className="mt-1 text-caption text-mist">
          Compartilhe este link com seus amigos:
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            type="text"
            value={link}
            readOnly
            aria-label="Link da sala"
            className="field min-h-11 min-w-0 flex-1"
            onClick={(e) => (e.target as HTMLInputElement).select()}
          />
          <button type="button" onClick={copyLink} className="btn-ice min-h-11">
            {copied ? "Copiado!" : "Copiar"}
          </button>
          <Link href={relativeHref} className="btn-ghost min-h-11 inline-flex items-center">
            Abrir
          </Link>
        </div>
        <p className="mt-2 text-caption text-mist">
          Expira em 24 horas ou após 6h de inatividade.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <button
        onClick={handleCreate}
        disabled={loading}
        className="btn-ghost"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
          <rect x="1" y="2" width="12" height="10" stroke="currentColor" strokeWidth="1.2" fill="none" />
          <path d="M6 5l3.5 2-3.5 2z" />
        </svg>
        {loading ? "Criando..." : "Criar sala de watch party"}
      </button>
      {error && (
        <p className="mt-2 text-caption text-signal">{error}</p>
      )}
    </div>
  );
}
