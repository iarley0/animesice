"use client";
import { useEffect, useState } from "react";
import { useRouter } from "@/runtime/navigation";
import Link from "@/runtime/link";
import { api, request, type RoomInfo } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PageTitle } from "@/components/ui/PageTitle";
import { formatDateTime } from "@/lib/time";
type Room = RoomInfo & { participants: number; status: string };

export default function Lobby() {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<{ rooms: Room[]; recent: Room[] }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    request<{ rooms: Room[]; recent: Room[] }>("/room")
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
  function cards(title: string, rooms: Room[]) {
    return (
      <section className="space-y-3">
        <h2 className="font-display text-xl">{title}</h2>
        {rooms.length === 0 && (
          <p className="text-mist">Nenhuma sala ainda. Que tal criar uma?</p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {rooms.map((room) => (
            <article
              key={room.id}
              className="min-w-0 rounded-md border border-ice/20 bg-panel p-4 [overflow-wrap:anywhere]"
            >
              <p className="font-mono text-sm text-ice">
                {room.status} · {room.participants}/{room.maxParticipants}{" "}
                online
              </p>
              <h3 className="my-2 text-lg">
                {room.animeSlug} · Episódio {room.episodeNumber}
              </h3>
              {room.scheduledAt && <p>{formatDateTime(room.scheduledAt)}</p>}
              <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                <Link className="btn-ice" href={"/sala/" + room.slug}>
                  Entrar
                </Link>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(location.origin + "/sala/" + room.slug)
                      .then(() => setNotice("Link copiado."))
                      .catch(() => setNotice("Código da sala " + room.slug))
                  }
                >
                  Copiar convite
                </button>
              </div>
            </article>
          ))}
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
          router.push("/sala/" + new FormData(e.currentTarget).get("code"));
        }}
      >
        <input
          required
          name="code"
          pattern="[a-zA-Z0-9_\-]{1,64}"
          aria-label="Código da sala"
          placeholder="Código da sala"
          className="field min-w-0"
        />
        <button type="submit" className="btn-ghost">Entrar por código</button>
      </form>
      {user ? (
        <details className="border border-hairline bg-panel p-4">
          <summary className="min-h-11 py-2 text-ice hover:underline">Criar sala</summary>
          <form
            className="mt-4 grid gap-3 sm:flex sm:flex-wrap sm:items-end [&>label]:min-w-0"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const date = String(f.get("date"));
              setBusy(true);
              setError("");
              try {
                const room = await api.createRoom({
                  animeSlug: String(f.get("slug"))
                    .trim()
                    .replace(/^.*\/animes\//, "")
                    .split("/")[0],
                  episodeNumber: Number(f.get("episode")),
                  isPublic: f.has("public"),
                  scheduledAt: date ? new Date(date).toISOString() : undefined,
                });
                router.push("/sala/" + room.slug);
              } catch {
                setError(
                  "Confira o anime, o episódio, a data e a verificação da conta.",
                );
                setBusy(false);
              }
            }}
          >
            <label>
              Link ou slug do anime
              <input className="field block" name="slug" required />
            </label>
            <label>
              Episódio
              <input
                className="field block w-24"
                type="number"
                min={1}
                defaultValue={1}
                name="episode"
                required
              />
            </label>
            <label>
              Agendar (opcional)
              <input
                type="datetime-local"
                name="date"
                className="field block"
              />
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-4 shrink-0 accent-ice" name="public" /> Pública (desmarque para só
              por convite)
            </label>
            <button type="submit" className="btn-ice" disabled={busy} aria-busy={busy}>
              {busy ? "Criando…" : "Criar sala"}
            </button>
          </form>
        </details>
      ) : (
        <Link className="btn-ghost" href="/entrar">
          Entre para criar sua sala
        </Link>
      )}
      {error && <p role="alert">{error}</p>}
      <p role="status">{notice}</p>
      {data ? (
        <>
          {user &&
            data.recent.length > 0 &&
            cards("Continuar com a sala", data.recent)}
          {cards(
            "Ao vivo",
            data.rooms.filter((r) => r.status === "Ativa"),
          )}
          {cards(
            "Agendadas",
            data.rooms.filter((r) => r.status === "Agendada"),
          )}
        </>
      ) : (
        !error && <p role="status">Carregando salas…</p>
      )}
    </div>
  );
}
