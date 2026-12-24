import { request } from "@/lib/api";

export type XpCategory = "CATALOG" | "SOCIAL" | "CURATION" | "COMMUNITY";

export type XpAction =
  | "Rating"
  | "UserAnimeList"
  | "Comment"
  | "CommunityList"
  | "CommunityListLike"
  | "AnimeRequestVote"
  | "AnimeRequestApproved";

export type SeasonTier = "Cristal" | "Safira" | "Aurora" | "Lendário";

export interface XpActionRule {
  action: XpAction;
  category: XpCategory;
  label: string;
  description: string;
  points: number;
  dailyActionCap: number;
  dedupeKey: string;
}

export interface XpTierRule {
  tier: SeasonTier;
  minXp: number;
  cosmeticStyle: string | null;
  cosmeticFrame: string | null;
}

export interface SeasonRulesResponse {
  actions: XpActionRule[];
  categoryDailyCaps: Record<XpCategory, number>;
  tiers: XpTierRule[];
  levelFormula: string;
  antiCheat: {
    ledgerImmutable: boolean;
    dedupeBy: string[];
    dailyResetTimezone: string;
  };
}

export interface SeasonInfo {
  id: string;
  code: string;
  name: string;
  theme: string | null;
  status: "ACTIVE" | "CLOSED" | string;
  startsAt: string;
  endsAt: string;
  closedAt?: string | null;
}

export interface SeasonProgress {
  xp: number;
  level: number;
  tier: SeasonTier;
  rankPosition: number | null;
  actionsCount: number;
  updatedAt: string | null;
}

export interface ActiveSeasonResponse {
  season: SeasonInfo | null;
  progress: SeasonProgress | null;
}

export interface LegacyBadge {
  id: string;
  userId: string;
  seasonId: string;
  badgeCode: string;
  badgeName: string;
  tier: SeasonTier | string;
  rankPosition: number | null;
  xpEarned: number;
  cosmeticStyle: string | null;
  cosmeticFrame: string | null;
  awardedAt: string;
  season: {
    id: string;
    code: string;
    name: string;
    theme: string | null;
    startsAt: string;
    endsAt: string;
    closedAt: string | null;
  };
}

export interface LegacySeasonSnapshot {
  seasonId: string;
  userId: string;
  xp: number;
  level: number;
  tier: SeasonTier | string;
  rankPosition: number | null;
  actionsCount: number;
  updatedAt: string;
  season: {
    id: string;
    code: string;
    name: string;
    theme: string | null;
    startsAt: string;
    endsAt: string;
    closedAt: string | null;
  };
}

export interface UserLegacyResponse {
  userId: string;
  badges: LegacyBadge[];
  seasons: LegacySeasonSnapshot[];
}

export function fetchSeasonRules(): Promise<SeasonRulesResponse> {
  return request<SeasonRulesResponse>("/seasons/rules");
}

export function fetchActiveSeason(): Promise<ActiveSeasonResponse> {
  return request<ActiveSeasonResponse>("/seasons/active");
}

export function fetchMyLegacy(): Promise<UserLegacyResponse> {
  return request<UserLegacyResponse>("/seasons/me/legacy");
}

export function fetchUserLegacy(userId: string): Promise<UserLegacyResponse> {
  return request<UserLegacyResponse>(
    `/users/${encodeURIComponent(userId)}/legacy`,
  );
}

export function getSeasonLevelFromXp(xp: number): number {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  return 1 + Math.floor(safeXp / 100);
}

export function getXpProgressPercent(xp: number): number {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  return safeXp % 100;
}

export function getTierBadgeClass(tier: string): string {
  switch (tier) {
    case "Lendário":
      return "border-amber-300/60 bg-amber-400/10 text-amber-200";
    case "Aurora":
      return "border-cyan-300/60 bg-cyan-400/10 text-cyan-200";
    case "Safira":
      return "border-sky-300/60 bg-sky-400/10 text-sky-200";
    case "Cristal":
    default:
      return "border-ice/40 bg-ice/10 text-ice";
  }
}

export const XP_CATEGORY_LABELS: Readonly<Record<XpCategory, string>> = {
  CATALOG: "Catálogo",
  SOCIAL: "Social",
  CURATION: "Curadoria",
  COMMUNITY: "Comunidade",
};
