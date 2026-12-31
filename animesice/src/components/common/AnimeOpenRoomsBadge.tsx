"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api, type RoomSummary } from "@/lib/api";

interface AnimeOpenRoomsBadgeProps {
  animeSlug: string;
}

export function AnimeOpenRoomsBadge({ animeSlug }: AnimeOpenRoomsBadgeProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);

  useEffect(() => {
    let active = true;
    let requestId = 0;

    async function load() {
      const id = ++requestId;
      try {
        const res = await api.getRoomLobby(animeSlug);
        if (!active || id !== requestId) return;
        setRooms(res.rooms.filter((r) => r.animeSlug === animeSlug));
      } catch {
        // non-blocking badge
      }
    }

    void load();

    const onVisibility = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [animeSlug]);

  const matchingRooms = rooms.filter((r) => r.animeSlug === animeSlug);
  if (matchingRooms.length === 0) return null;

  const firstRoom = matchingRooms[0];
  const label =
    matchingRooms.length === 1
      ? "1 sala aberta agora"
      : `${matchingRooms.length} salas abertas agora`;

  return (
    <Link
      href={`/sala/${encodeURIComponent(firstRoom.slug)}`}
      className="mt-3 inline-flex items-center gap-2 rounded-full border border-ice/40 bg-ice/10 px-3 py-1.5 font-mono text-caption text-ice transition-colors hover:bg-ice/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
    >
      <span
        className="h-2 w-2 rounded-full bg-signal animate-pulse"
        aria-hidden="true"
      />
      <span>{label}</span>
      <span className="text-snow underline">Entrar</span>
    </Link>
  );
}
