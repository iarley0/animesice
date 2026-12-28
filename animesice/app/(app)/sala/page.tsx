"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "@/runtime/navigation";
import Link from "@/runtime/link";
import {
  api,
  ApiError,
  type RoomInfo,
  type RoomLobbyResponse,
  type RoomSummary,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PageTitle } from "@/components/ui/PageTitle";
import { formatDateTime } from "@/lib/time";
import {
  buildRoomShareUrl,
  extractAnimeSlug,
  formatPlaybackTime,
  normalizeRoomStatus,
  parseInitialQueue,
  roomStatusLabel,
} from "@/lib/watch2gether";

function statusChipClass(status: RoomSummary["status"]): string {
  const normalized = normalizeRoomStatus(status);
  if (normalized === "SCHEDULED") {
    return "border-ice/50 bg-ice/10 text-ice";
  }
  if (normalized === "ENDED") {
    return "border-hairline bg-panel-subtle text-mist";
  }
  return "border-signal/50 bg-signal/15 text-signal";
}

export default function Lobby() {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<RoomLobbyResponse>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [createdRoom, setCreatedRoom] = useState<RoomInfo | null>(null);
  const [isPublic, setIsPublic] = useState(true);
  const createdBannerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (createdRoom && !createdRoom.isPublic) {
      createdBannerRef.current?.scrollIntoView({ block: "center" });
    }
  }, [createdRoom]);

  useEffect(() => {
    let live = true;
    api
      .getRoomLobby()
      .then((v) => {
        if (live) setData(v);
      })
      .catch(() => {
        if (live) setError("Não foi possível carregar as salas.");
      });
    return () => {
      live = false;
    };
  }, [user?.id]);

  function copyInvite(slug: string, token?: string | null) {
    const url = buildRoomShareUrl(window.location.origin, slug, token);
    navigator.clipboard
      .writeText(url)
      .then(() => setNotice("Link de convite copiado."))
      .catch(() => setNotice(`Código da sala: ${slug}`));
  }

  function renderCards(
    title: string,
    rooms: RoomSummary[],
    options?: { resumeMode?: boolean },
  ) {
    return (
      <section className="space-y-3">
        <h2 className="font-display text-xl text-snow">{title}</h2>
        {rooms.length === 0 && (
          <p className="text-body-sm text-mist">
            Nenhuma sala por aqui ainda. Que tal criar uma?
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {rooms.map((room) => {
            const normalized = normalizeRoomStatus(room.status);
            const savedSec = room.progressSec ?? 0;
            const href =
              options?.resumeMode && savedSec > 0
                ? `/sala/${encodeURIComponent(room.slug)}?t=${savedSec}`
                : `/sala/${encodeURIComponent(room.slug)}`;
            return (
              <article
                key={room.id}
                className="min-w-0 rounded-md border border-hairline bg-panel p-4 [overflow-wrap:anywhere] motion-safe:transition-colors hover:border-ice/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-caption uppercase tracking-wider ${statusChipClass(room.status)}`}
                    >
                      {roomStatusLabel(room.status)}
                    </span>
                    {options?.resumeMode && room.isPublic === false && (
                      <span className="inline-flex items-center rounded border border-hairline bg-ink px-2 py-0.5 font-mono text-caption text-mist">
                        Privada · requer convite
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-caption text-mist tabular-nums">
                    {room.participants}/{room.maxParticipants} online
                    {room.queueCount && room.queueCount > 0
                      ? ` · ${room.queueCount} na fila`
                      : ""}
                  </span>
                </div>
                <h3 className="my-2 font-sans text-lg font-medium text-snow">
                  {room.animeSlug} · Episódio {room.episodeNumber}
                </h3>
                {room.scheduledAt && normalized === "SCHEDULED" && (
                  <p className="text-body-sm text-ice">
                    Agendada para {formatDateTime(room.scheduledAt)}
                  </p>
                )}
                {options?.resumeMode && savedSec > 0 && (
                  <p className="font-mono text-caption text-mist tabular-nums">
                    Parou em {formatPlaybackTime(savedSec)}
                    {room.isHost ? " · Você é o Host" : ""}
                  </p>
                )}
                <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                  <Link
                    className="btn-ice min-h-11 justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                    href={href}
                  >
                    {options?.resumeMode && savedSec > 0
                      ? `Retomar em ${formatPlaybackTime(savedSec)}`
                      : normalized === "ENDED"
                        ? "Ver histórico"
                        : "Entrar na sala"}
                  </Link>
                  {normalized !== "ENDED" && (
                    <button
                      type="button"
                      aria-label={`Copiar link de convite da sala ${room.slug}`}
                      className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                      onClick={() => copyInvite(room.slug)}
                    >
                      Copiar convite
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-shelf space-y-8 px-4 py-6">
      <PageTitle text="Salas" badge="Watch2Gether" />

      <form
        className="grid max-w-lg gap-2 sm:grid-cols-[1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code") ?? "").trim();
          if (code) router.push(`/sala/${encodeURIComponent(code)}`);
        }}
      >
        <input
          required
          name="code"
          pattern="[a-zA-Z0-9_\-]{1,64}"
          aria-label="Código da sala"
          placeholder="Código da sala"
          className="field min-h-11 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        />
        <button
          type="submit"
          className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          Entrar por código
        </button>
      </form>

      {createdRoom && (
        <section
          ref={createdBannerRef}
          aria-live="polite"
          className="rounded-md border border-ice/50 bg-ice/5 p-4 space-y-3"
        >
          <p className="font-display text-lg text-ice">
            {createdRoom.status === "SCHEDULED"
              ? "Sala agendada com sucesso!"
              : "Sala criada com sucesso!"}
          </p>
          <p className="text-body-sm text-mist">
            Visibilidade:{" "}
            <strong className="text-snow">
              {createdRoom.isPublic ? "Pública" : "Somente por convite"}
            </strong>
            {createdRoom.scheduledAt
              ? ` · Início em ${formatDateTime(createdRoom.scheduledAt)}`
              : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                copyInvite(createdRoom.slug, createdRoom.inviteToken)
              }
              className="btn-ice min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              Copiar link de convite
            </button>
            <Link
              href={
                createdRoom.inviteToken
                  ? `/sala/${encodeURIComponent(createdRoom.slug)}?invite=${encodeURIComponent(createdRoom.inviteToken)}`
                  : `/sala/${encodeURIComponent(createdRoom.slug)}`
              }
              className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            >
              Abrir sala
            </Link>
          </div>
        </section>
      )}

      {user ? (
        <details className="rounded-md border border-hairline bg-panel p-4" open>
          <summary className="min-h-11 cursor-pointer py-2 font-display text-lg text-ice hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice">
            Criar ou agendar sala
          </summary>
          <form
            className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const animeSlug = extractAnimeSlug(String(f.get("slug") ?? ""));
              const episodeNumber = Number(f.get("episode"));
              const dateValue = String(f.get("date") ?? "").trim();
              const queueRaw = String(f.get("initialQueue") ?? "");
              const maxParticipants = Number(f.get("maxParticipants") ?? 20);

              if (dateValue) {
                const parsed = new Date(dateValue);
                if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
                  setError("Escolha uma data e hora futura para o agendamento.");
                  return;
                }
              }

              setBusy(true);
              setError("");
              setNotice("");
              try {
                const room = await api.createRoom({
                  animeSlug,
                  episodeNumber,
                  isPublic,
                  scheduledAt: dateValue
                    ? new Date(dateValue).toISOString()
                    : undefined,
                  initialQueue: parseInitialQueue(queueRaw, episodeNumber),
                  maxParticipants:
                    Number.isInteger(maxParticipants) && maxParticipants >= 2
                      ? Math.min(maxParticipants, 50)
                      : 20,
                  controlLocked: f.has("controlLocked"),
                });
                setCreatedRoom(room);
                if (room.isPublic) {
                  router.push(`/sala/${encodeURIComponent(room.slug)}`);
                } else {
                  setNotice("Sala privada criada. Copie o link de convite acima.");
                }
              } catch (err) {
                setError(
                  err instanceof ApiError
                    ? err.message
                    : "Confira o anime, o episódio, a data e a verificação da conta.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="min-w-0 space-y-1 text-body-sm text-mist">
              <span>Link ou slug do anime</span>
              <input
                className="field min-h-11 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                name="slug"
                placeholder="ex.: frieren"
                required
              />
            </label>
            <label className="min-w-0 space-y-1 text-body-sm text-mist">
              <span>Episódio inicial</span>
              <input
                className="field min-h-11 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                type="number"
                min={1}
                defaultValue={1}
                name="episode"
                required
              />
            </label>
            <label className="min-w-0 space-y-1 text-body-sm text-mist">
              <span>Agendar (opcional)</span>
              <input
                type="datetime-local"
                name="date"
                className="field min-h-11 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              />
            </label>
            <label className="min-w-0 space-y-1 text-body-sm text-mist">
              <span>Fila inicial (opcional, ex.: 2, 3, 4)</span>
              <input
                name="initialQueue"
                placeholder="2, 3, 4"
                className="field min-h-11 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              />
            </label>
            <label className="min-w-0 space-y-1 text-body-sm text-mist">
              <span>Limite de pessoas</span>
              <input
                type="number"
                name="maxParticipants"
                min={2}
                max={50}
                defaultValue={20}
                className="field min-h-11 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              />
            </label>

            <fieldset className="min-w-0 space-y-2 text-body-sm text-mist">
              <legend className="text-body-sm text-mist">Visibilidade</legend>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={isPublic}
                  onClick={() => setIsPublic(true)}
                  className={`min-h-11 rounded border px-3 py-1.5 text-caption font-mono uppercase tracking-wider motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                    isPublic
                      ? "border-ice bg-ice/15 text-ice"
                      : "border-hairline bg-ink text-mist hover:border-ice/50"
                  }`}
                >
                  Pública
                </button>
                <button
                  type="button"
                  aria-pressed={!isPublic}
                  onClick={() => setIsPublic(false)}
                  className={`min-h-11 rounded border px-3 py-1.5 text-caption font-mono uppercase tracking-wider motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                    !isPublic
                      ? "border-ice bg-ice/15 text-ice"
                      : "border-hairline bg-ink text-mist hover:border-ice/50"
                  }`}
                >
                  Somente convite
                </button>
              </div>
            </fieldset>

            <label className="flex min-h-11 items-center gap-2 text-body-sm text-mist md:col-span-2">
              <input
                type="checkbox"
                defaultChecked
                className="size-4 shrink-0 accent-ice"
                name="controlLocked"
              />
              Travar controles do player (somente host controla play/pause/seek)
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                className="btn-ice min-h-11 w-full justify-center md:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                disabled={busy}
                aria-busy={busy}
              >
                {busy ? "Criando…" : "Criar sala"}
              </button>
            </div>
          </form>
        </details>
      ) : (
        <Link
          className="btn-ghost inline-flex min-h-11 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          href="/entrar"
        >
          Entre para criar ou agendar sua sala
        </Link>
      )}

      {error && (
        <p
          role="alert"
          className="rounded border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" aria-live="polite" className="text-body-sm text-ice">
          {notice}
        </p>
      )}

      {data ? (
        <>
          {user &&
            data.recent.length > 0 &&
            renderCards("Continuar com a sala", data.recent, {
              resumeMode: true,
            })}
          {renderCards(
            "Ao vivo",
            data.rooms.filter((r) => normalizeRoomStatus(r.status) === "LIVE"),
          )}
          {renderCards(
            "Agendadas",
            data.rooms.filter(
              (r) => normalizeRoomStatus(r.status) === "SCHEDULED",
            ),
          )}
        </>
      ) : (
        !error && (
          <p role="status" className="text-body-sm text-mist">
            Carregando salas…
          </p>
        )
      )}
    </div>
  );
}
