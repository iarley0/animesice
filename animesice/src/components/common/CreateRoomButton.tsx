"use client";

import { useState } from "react";
import Link from "@/runtime/link";
import { api, ApiError, type RoomInfo } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { buildRoomShareUrl } from "@/lib/watch2gether";

interface CreateRoomButtonProps {
  animeSlug: string;
  episodeNumber: number;
  animeTitle?: string;
  label?: string;
  variant?: "ice" | "ghost";
  className?: string;
}

export function CreateRoomButton({
  animeSlug,
  episodeNumber,
  animeTitle,
  label = "Assistir com amigos",
  variant = "ice",
  className = "",
}: CreateRoomButtonProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [copied, setCopied] = useState(false);

  const displayTitle = animeTitle?.trim() || animeSlug;
  const summaryText = `Assistindo ${displayTitle} EP ${episodeNumber}`;

  async function handleCreate() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.createRoom({
        animeSlug,
        episodeNumber,
        isPublic: true,
      });
      setRoom(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao criar sala.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleVisibility() {
    if (!room || togglingVisibility) return;
    const nextIsPublic = !room.isPublic;
    setTogglingVisibility(true);
    setError(null);
    try {
      const updated = await api.updateRoomVisibility(room.slug, nextIsPublic);
      let nextInviteToken = nextIsPublic ? null : (room.inviteToken ?? null);
      setRoom((prev) =>
        prev
          ? {
              ...prev,
              isPublic: updated.isPublic,
              inviteToken: nextInviteToken,
            }
          : prev,
      );
      if (!nextIsPublic && !nextInviteToken) {
        const invite = await api.createRoomInvite(room.slug, 24);
        nextInviteToken = invite.token;
        setRoom((prev) =>
          prev ? { ...prev, inviteToken: nextInviteToken } : prev,
        );
      }
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Não foi possível alterar a privacidade da sala.",
      );
    } finally {
      setTogglingVisibility(false);
    }
  }

  function copyLink() {
    if (!room) return;
    const link = buildRoomShareUrl(
      window.location.origin,
      room.slug,
      room.isPublic ? null : room.inviteToken,
    );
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
      <p className={`text-body-sm text-mist ${className}`}>
        <Link href="/entrar" className="text-ice underline">
          Entre
        </Link>{" "}
        para assistir com amigos em watch party.
      </p>
    );
  }

  if (room) {
    const shareToken = room.isPublic ? null : room.inviteToken;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const link = buildRoomShareUrl(origin, room.slug, shareToken);
    const relativeHref = shareToken
      ? `/sala/${encodeURIComponent(room.slug)}?invite=${encodeURIComponent(shareToken)}`
      : `/sala/${encodeURIComponent(room.slug)}`;
    const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${summaryText} — vem assistir comigo: ${link}`)}`;

    return (
      <div
        role="region"
        aria-label="Convite da sala Watch Party"
        className={`rounded-md border border-ice/40 bg-panel p-4 shadow-lg shadow-black/30 ${className}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-body-sm font-semibold text-ice">
              Sala pronta para compartilhar!
            </p>
            <p className="mt-0.5 text-body-sm text-snow">{summaryText}</p>
          </div>
          <button
            type="button"
            onClick={handleToggleVisibility}
            disabled={togglingVisibility}
            aria-pressed={!room.isPublic}
            className="min-h-11 rounded border border-hairline bg-carbon/60 px-2.5 font-mono text-caption text-snow transition-colors hover:border-ice/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice disabled:opacity-60"
          >
            {togglingVisibility
              ? "Salvando..."
              : room.isPublic
                ? "Pública · tornar privada"
                : "Privada por link · tornar pública"}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={link}
            readOnly
            aria-label="Link da sala"
            className="field min-h-11 min-w-0 flex-1"
            onClick={(e) => (e.target as HTMLInputElement).select()}
          />
          <button type="button" onClick={copyLink} className="btn-ice min-h-11">
            {copied ? "Copiado!" : "Copiar link"}
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost inline-flex min-h-11 items-center"
          >
            WhatsApp
          </a>
          <Link
            href={relativeHref}
            className="btn-ghost inline-flex min-h-11 items-center"
          >
            Abrir sala
          </Link>
        </div>

        {error && <p className="mt-2 text-caption text-signal">{error}</p>}
        <p className="mt-2 text-caption text-mist">
          {room.isPublic
            ? "Qualquer pessoa com o link pode entrar e a sala aparece para a comunidade."
            : "Apenas quem tiver este link de convite pode entrar na sala."}{" "}
          Expira em 24h ou após 6h de inatividade.
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleCreate}
        disabled={loading}
        className={
          variant === "ice"
            ? "btn-ice inline-flex min-h-11 items-center gap-2"
            : "btn-ghost inline-flex min-h-11 items-center gap-2"
        }
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="currentColor"
          aria-hidden="true"
        >
          <rect
            x="1"
            y="2"
            width="12"
            height="10"
            stroke="currentColor"
            strokeWidth="1.2"
            fill="none"
          />
          <path d="M6 5l3.5 2-3.5 2z" />
        </svg>
        {loading ? "Criando sala..." : label}
      </button>
      {error && <p className="mt-2 text-caption text-signal">{error}</p>}
    </div>
  );
}
