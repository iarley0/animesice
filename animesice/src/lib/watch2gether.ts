import type { RoomQueueItem, RoomStatus } from "@/lib/api";

export function formatPlaybackTime(seconds: number | undefined | null): string {
  const safe = Math.max(0, Math.floor(seconds ?? 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function roomStatusLabel(status: RoomStatus | string | undefined): string {
  if (status === "SCHEDULED" || status === "Agendada") return "Agendada";
  if (status === "ENDED" || status === "Encerrada") return "Encerrada";
  return "Ao vivo";
}

export function normalizeRoomStatus(
  status: RoomStatus | string | undefined,
): RoomStatus {
  if (status === "SCHEDULED" || status === "Agendada") return "SCHEDULED";
  if (status === "ENDED" || status === "Encerrada") return "ENDED";
  return "LIVE";
}

export function parseInitialQueue(raw: string, currentEpisode: number): number[] {
  if (!raw.trim()) return [];
  const seen = new Set<number>([currentEpisode]);
  const result: number[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const n = Number(part);
    if (Number.isInteger(n) && n >= 1 && !seen.has(n)) {
      seen.add(n);
      result.push(n);
    }
  }
  return result.slice(0, 50);
}

export function extractAnimeSlug(input: string): string {
  return input
    .trim()
    .replace(/^.*\/animes\//, "")
    .split(/[/?#]/)[0] ?? "";
}

export function reorderQueueIds(
  items: RoomQueueItem[],
  fromIndex: number,
  toIndex: number,
): string[] | null {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return null;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return null;
  next.splice(toIndex, 0, moved);
  return next.map((item) => item.id);
}

export function buildRoomShareUrl(
  origin: string,
  slug: string,
  inviteToken?: string | null,
): string {
  const base = `${origin}/sala/${encodeURIComponent(slug)}`;
  if (!inviteToken) return base;
  return `${base}?invite=${encodeURIComponent(inviteToken)}`;
}
