"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, ApiError, type RoomInfo } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { buildRoomShareUrl } from "@/lib/watch2gether";
import type {
  CalendarScheduleItem,
  WeeklyCalendarResponse,
} from "@/lib/calendar";

const WEEKDAYS = [
  { day: 0, label: "Domingo" },
  { day: 1, label: "Segunda" },
  { day: 2, label: "Terça" },
  { day: 3, label: "Quarta" },
  { day: 4, label: "Quinta" },
  { day: 5, label: "Sexta" },
  { day: 6, label: "Sábado" },
] as const;

const SOURCE_LABELS: Record<string, string> = {
  favorites: "Favorito",
  "saved-list": "Lista salva",
  "owned-list": "Minha lista",
};

const WEEKDAY_IDX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getTodayInTimezone(timeZone: string): number {
  try {
    const short = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
    }).format(new Date());
    return WEEKDAY_IDX[short] ?? new Date().getDay();
  } catch {
    return new Date().getDay();
  }
}

export function PersonalCalendar() {
  const { user } = useAuth();
  const reduceMotion = usePrefersReducedMotion();
  const [calendar, setCalendar] = useState<WeeklyCalendarResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schedulingSlug, setSchedulingSlug] = useState<string | null>(null);
  const [formSlug, setFormSlug] = useState<string | null>(null);
  const [episodeInput, setEpisodeInput] = useState("1");
  const [scheduledAtInput, setScheduledAtInput] = useState("");
  const [isPublicInput, setIsPublicInput] = useState(true);
  const [roomError, setRoomError] = useState<{
    slug: string;
    message: string;
  } | null>(null);
  const [createdRooms, setCreatedRooms] = useState<Record<string, RoomInfo>>(
    {},
  );
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setCalendar(null);
      setError(null);
      return;
    }
    let live = true;
    setLoading(true);
    setError(null);
    api
      .getMyCalendar()
      .then((res) => {
        if (live) setCalendar(res);
      })
      .catch((e) => {
        if (live) {
          setError(
            e instanceof ApiError
              ? e.message
              : "Não foi possível carregar sua agenda personalizada.",
          );
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user]);

  const today = calendar?.timezone
    ? getTodayInTimezone(calendar.timezone)
    : new Date().getDay();

  function openScheduleForm(item: CalendarScheduleItem) {
    setFormSlug(item.slug);
    setEpisodeInput("1");
    setScheduledAtInput("");
    setIsPublicInput(true);
    setRoomError(null);
  }

  async function handleScheduleRoom(item: CalendarScheduleItem) {
    const ep = Number.parseInt(episodeInput, 10);
    if (!Number.isFinite(ep) || ep < 1) {
      setRoomError({
        slug: item.slug,
        message: "Informe um número de episódio válido (>= 1).",
      });
      return;
    }

    let scheduledAt: string | undefined;
    if (scheduledAtInput.trim()) {
      const parsed = new Date(scheduledAtInput);
      if (Number.isNaN(parsed.getTime())) {
        setRoomError({
          slug: item.slug,
          message: "Data/hora de agendamento inválida.",
        });
        return;
      }
      scheduledAt = parsed.toISOString();
    }

    setSchedulingSlug(item.slug);
    setRoomError(null);
    try {
      const room = await api.createRoom({
        animeSlug: item.slug,
        episodeNumber: ep,
        isPublic: isPublicInput,
        ...(scheduledAt ? { scheduledAt } : {}),
      });
      setCreatedRooms((prev) => ({ ...prev, [item.slug]: room }));
      setFormSlug(null);
    } catch (e) {
      setRoomError({
        slug: item.slug,
        message:
          e instanceof ApiError
            ? e.message
            : "Episódio indisponível ou erro ao criar a sala.",
      });
    } finally {
      setSchedulingSlug(null);
    }
  }

  function handleCopyRoomLink(slug: string, room: RoomInfo) {
    const link = buildRoomShareUrl(window.location.origin, room.slug, room.inviteToken);
    navigator.clipboard
      ?.writeText(link)
      .then(() => {
        setCopiedSlug(slug);
        setTimeout(() => setCopiedSlug(null), 2000);
      })
      .catch(() => {
        setRoomError({
          slug,
          message: "Não foi possível copiar o link automaticamente.",
        });
      });
  }

  if (!user) {
    return (
      <section
        aria-label="Agenda personalizada"
        className="mb-8 rounded-lg border border-hairline bg-panel p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-ice">
              Minha agenda semanal
            </h2>
            <p className="text-body-sm text-mist">
              Entre na sua conta para ver apenas os animes que você segue, no
              seu fuso horário, e agendar salas de Watch2Gether.
            </p>
          </div>
          <Link href="/entrar" className="btn-ice shrink-0">
            Entrar
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Minha agenda semanal"
      className="mb-10 space-y-4"
      aria-busy={loading}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="shelf-label">
            Minha agenda{" "}
            {calendar && (
              <span className="shelf-label-data">
                {calendar.total}{" "}
                {calendar.total === 1 ? "título" : "títulos"}
              </span>
            )}
          </h2>
          {calendar && (
            <p className="text-caption text-mist">
              Exibindo apenas seus favoritos e listas no fuso{" "}
              <span className="font-mono text-ice">{calendar.timezone}</span>.
            </p>
          )}
        </div>
        <Link href="/importar" className="btn-ghost text-body-sm">
          Importar MAL / AniList
        </Link>
      </div>

      {loading && (
        <p role="status" className="text-body-sm text-mist">
          Carregando sua agenda personalizada…
        </p>
      )}

      {error && (
        <p role="alert" className="text-body-sm text-signal">
          {error}
        </p>
      )}

      {calendar && calendar.total === 0 && !loading && (
        <div className="rounded-lg border border-hairline bg-panel p-5 text-body-sm text-mist">
          <p>
            Nenhum anime dos seus favoritos ou listas tem exibição semanal
            registrada ainda.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/importar" className="btn-ice">
              Importar lista
            </Link>
            <Link href="/aleatorio" className="btn-ghost">
              Surpreenda-me
            </Link>
          </div>
        </div>
      )}

      {calendar && calendar.total > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {WEEKDAYS.map(({ day, label }) => {
            const items = calendar.days[day] ?? [];
            const isToday = day === today;
            return (
              <section
                key={day}
                aria-label={isToday ? `${label} (Hoje)` : label}
                className={`rounded-lg border bg-panel ${
                  isToday
                    ? "border-ice ring-1 ring-ice/40"
                    : "border-hairline"
                } ${reduceMotion ? "" : "transition-colors"}`}
              >
                <h3
                  className={`flex items-center justify-between border-b px-3 py-2 font-display text-body font-semibold ${
                    isToday
                      ? "border-ice/40 bg-ice/10 text-ice"
                      : "border-hairline text-ice"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {label}
                    {isToday && (
                      <span className="rounded bg-ice px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink">
                        Hoje
                      </span>
                    )}
                  </span>
                  <span className="font-sans text-caption text-mist">
                    ({items.length})
                  </span>
                </h3>
                {items.length === 0 ? (
                  <p className="px-3 py-3 text-body-sm text-mist">—</p>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {items.map((item) => {
                      const createdRoom = createdRooms[item.slug];
                      const isScheduling = schedulingSlug === item.slug;
                      const itemError =
                        roomError?.slug === item.slug
                          ? roomError.message
                          : null;
                      return (
                        <li
                          key={`${day}-${item.animeId}-${item.time ?? "none"}`}
                          className="space-y-2 p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/animes/${item.slug}`}
                              className="min-w-0 flex-1 font-sans text-body-sm font-medium text-mist hover:text-ice"
                            >
                              <span className="line-clamp-2">{item.title}</span>
                            </Link>
                            {item.time && (
                              <span className="shrink-0 font-mono text-caption tabular-nums text-ice">
                                {item.time}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {item.sources.map((src) => (
                              <span
                                key={src}
                                className="rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-mist"
                              >
                                {SOURCE_LABELS[src] ?? src}
                              </span>
                            ))}
                          </div>
                          {createdRoom ? (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <Link
                                href={
                                  createdRoom.inviteToken
                                    ? `/sala/${encodeURIComponent(createdRoom.slug)}?invite=${encodeURIComponent(createdRoom.inviteToken)}`
                                    : `/sala/${encodeURIComponent(createdRoom.slug)}`
                                }
                                className="btn-ice px-2.5 py-1 text-caption"
                              >
                                Abrir sala
                              </Link>
                              <button
                                type="button"
                                className="btn-ghost px-2.5 py-1 text-caption"
                                onClick={() =>
                                  handleCopyRoomLink(item.slug, createdRoom)
                                }
                              >
                                {copiedSlug === item.slug
                                  ? "Copiado!"
                                  : "Copiar link"}
                              </button>
                            </div>
                          ) : formSlug === item.slug ? (
                            <form
                              className="space-y-2 rounded border border-hairline bg-ink p-2.5"
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleScheduleRoom(item);
                              }}
                            >
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <label className="text-caption text-mist">
                                  Episódio
                                  <input
                                    type="number"
                                    min={1}
                                    value={episodeInput}
                                    onChange={(e) =>
                                      setEpisodeInput(e.target.value)
                                    }
                                    className="field mt-1 block min-h-11 w-full py-1 text-caption"
                                    aria-label={`Episódio para ${item.title}`}
                                    required
                                  />
                                </label>
                                <label className="text-caption text-mist">
                                  Horário (opcional)
                                  <input
                                    type="datetime-local"
                                    value={scheduledAtInput}
                                    onChange={(e) =>
                                      setScheduledAtInput(e.target.value)
                                    }
                                    className="field mt-1 block min-h-11 w-full py-1 text-caption"
                                    aria-label={`Data e hora para ${item.title}`}
                                  />
                                </label>
                              </div>
                              <label className="flex min-h-11 items-center gap-2 text-caption text-mist">
                                <input
                                  type="checkbox"
                                  className="size-4 accent-ice"
                                  checked={isPublicInput}
                                  onChange={(e) =>
                                    setIsPublicInput(e.target.checked)
                                  }
                                />
                                Sala pública
                              </label>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="submit"
                                  className="btn-ice px-2.5 py-1 text-caption"
                                  disabled={isScheduling}
                                  aria-busy={isScheduling}
                                >
                                  {isScheduling
                                    ? "Criando sala…"
                                    : "Criar sala"}
                                </button>
                                <button
                                  type="button"
                                  className="btn-ghost px-2.5 py-1 text-caption"
                                  onClick={() => {
                                    setFormSlug(null);
                                    setRoomError(null);
                                  }}
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          ) : (
                            <button
                              type="button"
                              className="btn-ghost px-2.5 py-1 text-caption"
                              disabled={isScheduling}
                              aria-label={`Agendar sala para ${item.title}`}
                              onClick={() => openScheduleForm(item)}
                            >
                              Agendar sala
                            </button>
                          )}
                          {itemError && (
                            <p role="alert" className="text-caption text-signal">
                              {itemError}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
