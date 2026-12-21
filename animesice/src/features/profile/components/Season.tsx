"use client";
import Link from "@/runtime/link";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { PageTitle } from "@/components/ui/PageTitle";
import { UserProfilePreview } from "@/features/social/components/UserProfilePreview";
import { getVipEvolutionTier } from "@/features/vip/cosmetics";

type Entry = {
  id: string;
  name: string | null;
  userName: string | null;
  avatar: string | null;
  xp: number;
  level: number;
  badge: string;
  position: number;
};
type Board = {
  season: string;
  seasons: string[];
  data: Entry[];
  progress: Entry | null;
  totalPages: number;
  rules: { action: string; label: string; points: number; cap: number }[];
};

export function Season({
  userId,
  home = false,
}: {
  userId?: string;
  home?: boolean;
}) {
  const [season, select] = useState("");
  const [page, setPage] = useState(1);
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const q = new URLSearchParams({
      page: String(page),
      limit: home ? "3" : userId ? "1" : "20",
    });
    if (season) q.set("season", season);
    if (userId) q.set("userId", userId);
    request<Board>("/comunidade/ranking?" + q)
      .then((b) => {
        if (live) setBoard(b);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [season, page, userId, home]);
  if (error) return <p role="alert">Não foi possível carregar a temporada.</p>;
  if (!board) return <p role="status">Carregando temporada…</p>;
  const me = board.progress;
  return (
    <section className="my-6 space-y-4 rounded-lg border border-ice/20 bg-linear-to-br from-ice/10 to-panel p-5 text-snow">
      {home ? (
        <Link
          className="inline-flex min-h-11 items-center font-display text-xl text-ice hover:underline active:text-snow"
          href="/comunidade/ranking"
        >
          No topo da temporada ↗
        </Link>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {userId ? (
            <Link className="btn-ghost" href="/comunidade/ranking">Conquistas da comunidade ↗</Link>
          ) : (
            <PageTitle text="Ranking da comunidade" badge="XP" />
          )}
          <select
            aria-label="Temporada"
            className="field min-h-11 sm:w-auto"
            value={board.season}
            onChange={(e) => {
              select(e.target.value);
              setPage(1);
            }}
          >
            {board.seasons.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
      {!home && (userId || me) && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {me && (
            <span
              className={
                "rounded-full border px-3 py-1 " +
                getVipEvolutionTier(me.level).badgeClass
              }
            >
              {me.badge} · {board.season}
            </span>
          )}
          <strong>
            {userId ? "" : "Sua posição · "}
            {me ? "#" + me.position : "Sem posição"} · Nível {me?.level ?? 1}
          </strong>
          <progress
            aria-label="Progresso para o próximo nível"
            className="accent-ice"
            value={(me?.xp ?? 0) % 100}
            max={100}
          />
          {me?.xp ?? 0} XP
        </div>
      )}
      {!userId && (
        <>
          <ol className="divide-y divide-hairline">
            {board.data.map((row) => (
              <li key={row.id} className="flex items-center gap-4 py-3">
                <span className="font-mono text-ice">#{row.position}</span>
                <UserProfilePreview
                  user={row}
                  className="min-w-0 flex-1 truncate"
                >
                  {row.name || row.userName || "Usuário"}
                </UserProfilePreview>
                <span className="text-sm">
                  Nível {row.level} · {row.xp} XP
                </span>
              </li>
            ))}
          </ol>
          {!board.data.length && (
            <p>Avalie um anime para estrear no ranking.</p>
          )}
          {!home && (
            <PaginationControls
              label="Ranking"
              page={page}
              totalPages={board.totalPages}
              onPageChange={setPage}
            />
          )}
        </>
      )}
      {!home && (
        <details>
          <summary className="cursor-pointer py-3 text-ice">
            Como ganhar XP
          </summary>
          <p className="mb-3 text-sm text-mist">
            Temporadas trimestrais. A cada 100 XP, um nível. Os limites
            reiniciam à meia-noite UTC. Cada ação conta uma vez por anime, texto
            de comentário, título de lista ou pedido, mesmo após exclusão.
          </p>
          {board.rules.map((rule) => (
            <p key={rule.action} className="py-1">
              {rule.label} · +{rule.points} XP · até {rule.cap} por dia
            </p>
          ))}
        </details>
      )}
    </section>
  );
}

export function Likes({ id }: { id: string }) {
  const [items, setItems] = useState<{ title: string; href: string }[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    request<{ title: string; href: string }[]>("/users/" + id + "/likes")
      .then((v) => {
        if (live) setItems(v);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (error) return <p role="alert">Não foi possível carregar as curtidas.</p>;
  if (!items) return <p role="status">Carregando curtidas…</p>;
  return items.length ? (
    <ul>
      {items.map((item) => (
        <li key={item.href} className="border-b border-hairline py-4">
          <Link href={item.href} className="line-clamp-2 min-h-11 text-ice hover:underline active:text-snow">
            {item.title}
          </Link>
        </li>
      ))}
    </ul>
  ) : (
    <p>Nenhuma curtida pública ainda.</p>
  );
}
