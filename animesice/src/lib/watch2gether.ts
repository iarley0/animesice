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

export function resolveRoomResumeAtSec(params: {
  urlResumeSec?: number;
  roomEpisodeNumber: number;
  resume?: { episodeNumber?: number | null; progressSec?: number | null } | null;
}): number {
  if (
    typeof params.urlResumeSec === "number" &&
    Number.isFinite(params.urlResumeSec) &&
    params.urlResumeSec > 0
  ) {
    return Math.floor(params.urlResumeSec);
  }
  const resume = params.resume;
  if (
    resume &&
    typeof resume.progressSec === "number" &&
    Number.isFinite(resume.progressSec) &&
    resume.progressSec > 0 &&
    resume.episodeNumber === params.roomEpisodeNumber
  ) {
    return Math.floor(resume.progressSec);
  }
  return 0;
}

export function stripResumeQueryParam(url: string): string {
  const [withoutHash, hash] = url.split("#", 2);
  const queryIndex = withoutHash.indexOf("?");
  if (queryIndex === -1) return url;
  const base = withoutHash.slice(0, queryIndex);
  const params = new URLSearchParams(withoutHash.slice(queryIndex + 1));
  if (!params.has("t")) return url;
  params.delete("t");
  const nextQuery = params.toString();
  const nextUrl = nextQuery ? `${base}?${nextQuery}` : base;
  return hash !== undefined ? `${nextUrl}#${hash}` : nextUrl;
}

export function shouldApplyJoinedResume(params: {
  joinedEpisodeNumber?: number;
  joinedResumeEpisodeNumber?: number;
  joinedResumeAtSec?: number;
  currentEpisodeNumber?: number | null;
  initialResumeEpisodeNumber?: number | null;
  episodeAdvanced: boolean;
}): boolean {
  if (
    typeof params.joinedResumeAtSec !== "number" ||
    !Number.isFinite(params.joinedResumeAtSec) ||
    params.joinedResumeAtSec <= 0
  ) {
    return false;
  }
  if (params.episodeAdvanced) return false;
  const currentEp = params.currentEpisodeNumber;
  if (typeof currentEp !== "number") return false;
  if (typeof params.joinedResumeEpisodeNumber === "number") {
    return params.joinedResumeEpisodeNumber === currentEp;
  }
  if (
    typeof params.initialResumeEpisodeNumber === "number" &&
    params.initialResumeEpisodeNumber !== currentEp
  ) {
    return false;
  }
  if (typeof params.joinedEpisodeNumber === "number") {
    return params.joinedEpisodeNumber === currentEp;
  }
  return true;
}
