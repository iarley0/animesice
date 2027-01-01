import type {
  AdminGachaRouletteResponse,
  GachaCatalogItem,
  GachaItemAmount,
  GachaEssenceKind,
  GachaRewardCode,
  GachaRewardCodeInput,
  GachaRewardsHubResponse,
  GachaRoulettePrizeCategory,
  GachaRouletteSpinResult,
} from "@/types";
import type {
  Anime,
  Episode,
  Genre,
  Paginated,
  CommentItem,
  Rating,
  RatingStats,
  UserRating,
  AnimeStats,
  ToggleFavoriteResponse,
  CheckFavoriteResponse,
  ToggleLikeResponse,
  ContinueWatchingItem,
  AnimeWatchHistoryEntry,
  WatchHistoryItem,
  NotificationItem,
  NotificationListResponse,
  AdminNotificationDetail,
  AdminNotificationHistoryResponse,
  AdminNotificationRecipient,
  AdminNotificationCategory,
  AdminNotificationAudience,
  SendAdminNotificationInput,
  AdminNotificationSendResult,
  CommentRepliesResponse,
  PublicUserProfile,
  PublicAnimeListItem,
  PublicFavoriteItem,
  PublicActivityEvent,
  CalendarResponse,
  GenreAnimesResponse,
  AnimeFilters,
  UserAnimeListItem,
  CheckListResponse,
  NotificationPreference,
  AnimeRequestItem,
  SiteFeedbackItem,
  ReportListResponse,
  ReportItem,
  ModerationActionItem,
  WatchStatus,
  PrivacySettings,
  SocialPost,
  PostCommentItem,
  FeedItem,
  GachaPull,
  GachaCardInfo,
  AdminGachaCard,
  AdminGachaCardSet,
  AdminGachaSkin,
  GachaStatus,
  GachaPointsPage,
  CrystalPage,
  GachaShop,
  GachaLoadout,
  GachaLoadoutSlot,
  GachaListing,
  GachaListingPage,
  GachaSpinPreview,
  GachaBypassCheckout,
  GachaBypassStatus,
  GachaCollectionResponse,
  GachaCollectionProgress,
  GachaEngagementPilotDashboard,
  GachaRankingEntry,
  GachaPointsBalance,
  GachaPointsAdjustmentResult,
  GachaPointsResetResult,
  GachaRankingResetResult,
  GachaPointsAdjustmentAction,
  GachaPointsAdjustmentTarget,
  GachaEncyclopedia,
  GachaEncyclopediaOwner,
  GachaWishlistResponse,
  GachaWishlistQuery,
  GachaInterestedUser,
  GachaFeatured,
  GachaProfileShowcase,
  GachaSkinsResponse,
  GachaSkinSpinActivity,
  GachaSkin,
  GachaBoxTier,
  GachaEconomyInventory,
  GachaFoil,
  GachaItemKind,
  GachaStoneItemKind,
  GachaFoilExtractPreview,
  GachaFoilExtractResult,
  GachaEconomyListingItem,
  GachaEconomyOrder,
  GachaMarketOffer,
  GachaEconomyPage,
  GachaEconomyOffer,
  GachaMarketMission,
  GachaMarketHistory,
  GachaEconomyOdds,
  GachaOwnedSkinCopy,
  GachaTradeUpCardsResponse,
  GachaTradeUpSkinsResponse,
  GachaTrade,
  UserSearchResult,
  FeedbackStatus,
  BlogPost,
  BlogPostInput,
} from "@/types";
import type { RollAnimConfig } from "@/components/gacha/RollStage";

// Re-export da sanção de URL — módulo puro em url.ts; aqui por compat.
export { isValidRemoteUrl, safeImageSrc } from "@/lib/url";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Normaliza a base da API: o backend usa o global prefix `api` (NestJS
 * setGlobalPrefix). Se o PUBLIC_API_URL vier sem o sufixo (ex.:
 * "https://api.animesice.app"), a gente acrescenta — um env errado não pode
 * derrubar todas as chamadas (404 em tudo).
 */
function normalizeApiUrl(raw: string | undefined): string {
  const base = (raw ?? "").trim().replace(/\/$/, "");
  if (!base) {
    return isDev
      ? "http://localhost:3001/api"
      : "https://api.animesice.app/api";
  }
  // Aceita origens com path (ex.: /api, /v1/api) — só evita duplicar o sufixo.
  return base.endsWith("/api") ? base : `${base}/api`;
}

export const API_URL = normalizeApiUrl(
  process.env.PUBLIC_API_URL ?? process.env.NEXT_PUBLIC_API_URL,
);

export interface User {
  id: string;
  email: string;
  name: string;
  userName: string | null;
  avatar: string | null;
  profileCover: string | null;
  bio: string | null;
  myAnimeList: string | null;
  role: string;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  supporterVipUntil?: string | null;
  isSupporterVip?: boolean;
  isVip?: boolean;
  vipTier?: string | null;
  vipExpiresAt?: string | null;
  vipMonths?: number;
  hasAdFree?: boolean;
  remainingVipDays?: number;
  discordUsername?: string | null;
  discordAvatar?: string | null;
  discordLinkedAt?: string | null;
  discordRoleSyncStatus?: DiscordRoleSyncStatus;
  discordRoleSyncedAt?: string | null;
  vipNameStyle?: VipNameStyle | null;
  vipAvatarFrame?: VipAvatarFrame | null;
  profileBackground?: ProfileBackgroundOption | null;
}

export type VipNameStyle = "ice-glow" | "aurora" | "crimson-gold" | "sakura" | "prism";
export type VipAvatarFrame = "crystal" | "gold-ring" | "neon-ice" | "eclipse";

export interface ProfileBackgroundOption {
  key: string;
  name: string;
  imageUrl: string;
  vipOnly?: boolean;
}

export interface AdminProfileBackground {
  id: string;
  key: string;
  name: string;
  imageUrl: string;
  vipOnly: boolean;
  enabled: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProfileBackgroundInput {
  key: string;
  name: string;
  imageUrl: string;
  vipOnly?: boolean;
  sort?: number;
}

export interface UpdateProfileBackgroundInput {
  name?: string;
  imageUrl?: string;
  vipOnly?: boolean;
  enabled?: boolean;
  sort?: number;
}

export type VipOrderStatus = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED" | "REVERSED";
export type DiscordRoleSyncStatus = "UNLINKED" | "IDLE" | "PENDING" | "SYNCED" | "NOT_IN_GUILD" | "FAILED";
export type AdblockMode = "off" | "soft" | "hard";

export interface VipConfig {
  maxAccumulatedDays: number;
  expiryReminderDays: number;
  adblockMode: AdblockMode;
  adblockCountdownSeconds: number;
  adblockSnoozeMinutes: number;
  discordInviteUrl: string;
  gachaDailyBonusPct: number;
  gachaWatchCrystalsPct: number;
  gachaExtraSpinsPerHour: number;
  gachaMarketTaxPct: number;
  animeRequestVoteWeight: number;
}

export interface VipPublicConfig extends VipConfig {
  paymentAvailable: boolean;
  discordOAuthAvailable: boolean;
  discordBotAvailable: boolean;
}

export interface AdblockPublicConfig {
  mode: AdblockMode;
  countdownSeconds: number;
  snoozeMinutes: number;
  basicMonthlyPriceCents: number;
  basicMonthlyDurationDays: number;
}

export interface VipPackageItem {
  id: string;
  code: string;
  label: string;
  durationDays: number;
  priceCents: number;
  active?: boolean;
  sort?: number;
}

export interface VipPlanItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  badgeLabel: string;
  tier: string;
  active?: boolean;
  packages: VipPackageItem[];
}

export interface DiscordLinkStatus {
  oauthConfigured?: boolean;
  botConfigured?: boolean;
  inviteUrl?: string;
  linked: boolean;
  discordUserId?: string | null;
  discordUsername: string | null;
  discordAvatar: string | null;
  discordLinkedAt: string | null;
  syncStatus: DiscordRoleSyncStatus;
  syncedAt: string | null;
}

export interface VipPublicData {
  config: VipPublicConfig;
  plans: VipPlanItem[];
  userStatus: {
    isVip: boolean;
    isSupporterVip: boolean;
    hasAdFree: boolean;
    vipTier: string | null;
    vipExpiresAt: string | null;
    vipMonths: number;
    remainingVipDays: number;
    discord: DiscordLinkStatus;
  } | null;
}

export interface VipOrderResponse {
  id: string;
  planSlug: string;
  tier: string;
  durationDays: number;
  amountCents: number;
  status: VipOrderStatus;
  provider: string;
  checkoutUrl: string | null;
  expiresAt: string | null;
  confirmedAt: string | null;
  reversedAt: string | null;
  createdAt: string;
  entitlement?: {
    isVip: boolean;
    isSupporterVip: boolean;
    hasAdFree: boolean;
    vipTier: string | null;
    vipExpiresAt: string | null;
    vipMonths: number;
    remainingVipDays: number;
  };
}

export interface VipAdminSummary {
  config: VipConfig;
  paymentAvailable: boolean;
  discord: {
    oauthConfigured: boolean;
    botConfigured: boolean;
    inviteUrl: string;
    linkedUsers: number;
    syncedRoles: number;
    notInGuild: number;
    pendingOrFailed: number;
  };
  plans: VipPlanItem[];
  totals: {
    activePaidVipUsers: number;
    paidOrdersCount: number;
    pendingOrdersCount: number;
    totalRevenueCents: number;
    monthRevenueCents: number;
  };
}

export interface AdminVipOrderItem extends VipOrderResponse {
  user: { id: string; name: string | null; userName: string | null; email: string };
  package: { code: string; label: string };
}

export interface AdminVipSubscriberItem {
  id: string;
  email: string;
  name: string | null;
  userName: string | null;
  vipTier: string | null;
  vipExpiresAt: string | null;
  vipAccumulatedDays: number;
  discordUserId: string | null;
  discordUsername: string | null;
  discordRoleSyncStatus: DiscordRoleSyncStatus;
  discordRoleSyncedAt: string | null;
  isVip: boolean;
  remainingVipDays: number;
  vipMonths: number;
}

export type DonationStatus = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED" | "REVERSED";
export interface DonationAdminConfig { modalEnabled: boolean; minAmountCents: number; maxAmountCents: number; suggestedAmountsCents: number[]; featuredAmountCents: number; vipDays: number; modalDelayMs: number; modalCloseSeconds: number; snoozeMinutes: number; snoozeDailyLimit: number }
export interface DonationPublicConfig extends DonationAdminConfig { livePixAvailable: boolean }
export interface DonationSnoozeState { count: number; limit: number; remaining: number; snoozedUntil: string | null; isSnoozed: boolean; dayKey: string }
export interface PublicDonationItem { id: string; displayName: string; userName: string | null; avatar: string | null; initial: string; isVip: boolean; amountCents: number; message: string | null; confirmedAt: string; timeLabel: string }
export interface PublicLeaderboardEntry { rank: number; displayName: string; userName: string | null; avatar: string | null; initial: string; isVip: boolean; donationCount: number; totalAmountCents: number; latestMessage: string | null; latestConfirmedAt: string }
export interface DonationModalData { config: DonationPublicConfig; isVip: boolean; supporterVipUntil: string | null; snooze: DonationSnoozeState; topDay: PublicLeaderboardEntry[]; topMonth: PublicLeaderboardEntry[]; latest: PublicDonationItem[] }
export interface DonationOverviewData { config: DonationPublicConfig; isVip: boolean; supporterVipUntil: string | null; latest: PublicDonationItem[]; leaderboards: { week: PublicLeaderboardEntry[]; month: PublicLeaderboardEntry[]; year: PublicLeaderboardEntry[] } }
export interface DonationCheckoutResponse { id: string; status: DonationStatus; amountCents: number; message: string | null; anonymous: boolean; vipDays: number; checkoutUrl: string | null; expiresAt: string | null; confirmedAt: string | null; createdAt: string; supporterVipUntil?: string | null }
export interface AdminDonationItem { id: string; amountCents: number; status: DonationStatus; message: string | null; anonymous: boolean; messageHidden: boolean; nameHidden: boolean; vipDays: number; confirmedAt: string | null; createdAt: string; user: { id: string; name: string | null; userName: string | null; email: string } }
export interface AdminDonationSummary { config: DonationPublicConfig; livePixAvailable: boolean; totals: { confirmedCount: number; confirmedAmountCents: number; pendingCount: number; uniqueDonors: number; activeVipUsers: number }; recentPeriod: { todayAmountCents: number; monthAmountCents: number } }

export interface AuthResponse {
  user: User;
}

export interface RegisterResponse {
  message: string;
}

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

/** Resposta de /stream/source — contrato do backend. */
export interface StreamSource {
  animeSlug: string;
  episodeNumber: number;
  src: string;
  rawVideoUrl: string | null;
  embedUrl: string | null;
  reextracted: boolean;
  thumbnailUrl: string | null;
  availableSources?: { id: string; label: string }[];
  selectedSourceId?: string | null;
}

/** Proxy interno do backend: mesmo dominio, sem XFO/CSP bloqueando iframe. */
export function isProxyEmbed(url: string): boolean {
  return url.includes("/embed/proxy?");
}

/**
 * Extrai mensagem de erro do shape `{ message: string | string[] }` do backend.
 */
export function readErrorMessage(
  data: unknown,
  fallback = "Erro desconhecido",
): string {
  if (typeof data === "object" && data !== null && "message" in data) {
    const message = (data as { message: unknown }).message;
    return Array.isArray(message) ? message.join(", ") : String(message);
  }
  return fallback;
}

let isRefreshing = false;
let refreshPromise: Promise<void> | null = null;

/** Safety timeout: if the refresh takes longer than 10 s, abort the fetch
 *  so the promise rejects cleanly and the next caller can retry. Without
 *  this, a stalled refresh permanently blocks all 401-retry paths. */
const REFRESH_TIMEOUT_MS = 10_000;

async function ensureRefresh(): Promise<void> {
  if (isRefreshing && refreshPromise) return refreshPromise;
  isRefreshing = true;
  const ac = new AbortController();
  refreshPromise = (async () => {
    const timer = setTimeout(() => ac.abort(), REFRESH_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        signal: ac.signal,
      });
      if (!res.ok) throw new ApiError(res.status, "Sessao expirada.");
    } catch (e) {
      if (ac.signal.aborted) throw new ApiError(503, "Refresh timeout.");
      throw e;
    } finally {
      clearTimeout(timer);
      isRefreshing = false;
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...((options.headers as Record<string, string>) || {}),
  };

  // Só métodos idempotentes entram no retry de 429 (rate-limit no Cloudflare/
  // backend compartilha IP — um pico no SSR pode estourar o throttler).
  const method = (options.method ?? "GET").toUpperCase();
  const retryable =
    method === "GET" || method === "HEAD" || method === "OPTIONS";
  const maxAttempts = retryable ? 3 : 1;

  const exec = () =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });

  let res = await exec();
  for (
    let attempt = 1;
    res.status === 429 && attempt < maxAttempts;
    attempt++
  ) {
    await new Promise((r) => setTimeout(r, 400 * attempt));
    res = await exec();
  }

  if (res.status === 401 && (!path.startsWith("/auth/") || path.startsWith("/auth/sessions"))) {
    const hasSession =
      typeof document !== "undefined" &&
      document.cookie.split(";").some((c) => c.trim().startsWith("role="));
    if (!hasSession) {
      throw new ApiError(401, "Sessão expirada.");
    }
    await ensureRefresh();
    res = await exec();
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new ApiError(res.status, readErrorMessage(data));
  }

  return data as T;
}

async function revalidateBlogCache(): Promise<void> {
  if (typeof window === "undefined") return;
  await fetch("/api/blog/revalidate", {
    method: "POST",
    credentials: "include",
  }).catch(() => undefined);
}

async function revalidateAdminCache(
  slug?: string,
  tags?: string[],
): Promise<void> {
  if (typeof window === "undefined") return;
  await fetch("/api/admin/revalidate", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, tags }),
  }).catch(() => undefined);
}

type GachaPullResponse = GachaPull;

export const api = {
  register: (body: {
    name: string;
    email: string;
    password: string;
    userName?: string;
    turnstileToken?: string;
  }) =>
    request<RegisterResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string; turnstileToken?: string }) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  verifyEmail: (email: string, code: string) =>
    request<{ message: string }>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    }),

  resendVerification: (email: string) =>
    request<{ message: string }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  me: () => request<User>("/user/me"),

  logout: () =>
    request<{ message: string }>("/auth/logout", {
      method: "POST",
    }),

  changeEmail: (newEmail: string, password: string) =>
    request<{ message: string; token?: string }>("/auth/change-email", {
      method: "POST",
      body: JSON.stringify({ newEmail, password }),
    }),

  confirmEmail: (token: string) =>
    request<{ message: string }>("/auth/confirm-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string; token?: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, newPassword: string) =>
    request<{ message: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    }),

  updateProfile: (body: { name?: string; userName?: string }) =>
    request<User>("/auth/update-profile", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // --- Catálogo (públicos) ---
  listAnimes: (page = 1, limit = 12, search?: string, signal?: AbortSignal) =>
    request<Paginated<Anime>>(
      `/anime?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
      signal ? { signal } : undefined,
    ),

  filterAnimes: (filters: AnimeFilters) => {
    const params = new URLSearchParams();
    if (filters.page) params.set("page", String(filters.page));
    if (filters.limit) params.set("limit", String(filters.limit));
    if (filters.search) params.set("search", filters.search);
    if (filters.genres) params.set("genres", filters.genres);
    if (filters.status) params.set("status", filters.status);
    if (filters.audio) params.set("audio", filters.audio);
    if (filters.format) params.set("format", filters.format);
    if (filters.year) params.set("year", String(filters.year));
    if (filters.season) params.set("season", filters.season);
    if (filters.ageRating) params.set("ageRating", filters.ageRating);
    if (filters.minScore) params.set("minScore", String(filters.minScore));
    if (filters.maxScore) params.set("maxScore", String(filters.maxScore));
    if (filters.sort) params.set("sort", filters.sort);
    return request<Paginated<Anime>>(`/anime?${params.toString()}`);
  },

  getAnime: (slug: string) => request<Anime>(`/anime/${slug}`),

  getRandomAnime: (q = new URLSearchParams()) => request<Anime | null>(`/anime/random?${q}`),

  getTopAnimes: (limit = 20) => request<Anime[]>(`/anime/top?limit=${limit}`),

  getTrendingAnimes: (limit = 20, sinceDays = 7) =>
    request<Anime[]>(`/anime/trending?limit=${limit}&sinceDays=${sinceDays}`),

  getRecentlyAddedAnimes: (limit = 20) =>
    request<Anime[]>(`/anime/recently-added?limit=${limit}`),

  getCalendar: (season?: string, year?: number) =>
    request<CalendarResponse>(
      `/anime/calendar${season ? `?season=${season}` : ""}${year ? `${season ? "&" : "?"}year=${year}` : ""}`,
    ),

  getMyCalendar: (timezone?: string) =>
    request<import("@/lib/calendar").WeeklyCalendarResponse>(
      `/calendar/me${timezone ? `?timezone=${encodeURIComponent(timezone)}` : ""}`,
    ),

  importList: (body: {
    source: "mal" | "anilist";
    destination: "favorites" | "community-list";
    listSlug?: string;
    username?: string;
    xml?: string;
    payload?: Record<string, unknown>;
  }) =>
    request<ImportResult>("/import", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  importUpload: (formData: FormData) =>
    request<ImportResult>("/import/upload", {
      method: "POST",
      body: formData,
    }),

  // --- Blog (leitura pública) ---
  listBlogPosts: (page = 1, limit = 24) =>
    request<Paginated<BlogPost>>(
      `/blog-posts?published=true&page=${page}&limit=${limit}`,
    ),

  getBlogPost: (slug: string) =>
    request<BlogPost>(`/blog-posts/slug/${encodeURIComponent(slug)}`),

  getGenreAnimes: (slug: string, page = 1, limit = 24) =>
    request<GenreAnimesResponse>(
      `/genre/${slug}/animes?page=${page}&limit=${limit}`,
    ),

  getEpisodes: (slug: string) => request<Episode[]>(`/anime/${slug}/episodes`),

  getEpisode: (slug: string, number: number) =>
    request<Episode & { anime: Anime }>(`/episode/${slug}/${number}`),

  latestEpisodes: (limit = 12) =>
    request<(Episode & { anime: Anime })[]>(`/episode/latest?limit=${limit}`),

  // --- Streaming ---

  // --- Source cache (sessionStorage, aligned with the 5m CDN TTL) ---
  _sourceCache: {
    get(
      slug: string,
      episode: number,
      sourceId?: string | null,
    ): StreamSource | null {
      try {
        const key = `src:v2:${slug}:${episode}${sourceId ? `:${sourceId}` : ""}`;
        const raw = sessionStorage.getItem(key);
        if (!raw) return null;
        const { source, ts } = JSON.parse(raw) as {
          source: StreamSource;
          ts: number;
        };
        // A signed stream URL must not outlive the server/CDN cache window.
        // The backend contract should still provide a URL valid for at least
        // this interval (with operational safety margin).
        if (Date.now() - ts > 300_000) {
          sessionStorage.removeItem(key);
          return null;
        }
        return source;
      } catch {
        return null;
      }
    },
    set(
      slug: string,
      episode: number,
      source: StreamSource,
      sourceId?: string | null,
    ) {
      try {
        sessionStorage.setItem(
          `src:v2:${slug}:${episode}${sourceId ? `:${sourceId}` : ""}`,
          JSON.stringify({ source, ts: Date.now() }),
        );
      } catch {
        /* quota exceeded — ignore */
      }
    },
  },

  streamSource: (animeSlug: string, episodeNumber: number, refresh = false) =>
    request<StreamSource>(
      `/stream/source?anime=${encodeURIComponent(animeSlug)}&episode=${episodeNumber}${refresh ? "&refresh=1" : ""}`,
    ),

  /**
   * Solicita extração assíncrona de um episódio. Retorna 202 com jobId
   * quando extração é necessária, ou o StreamSource diretamente se o vídeo
   * já está disponível.
   */
  streamSourceAsync: (animeSlug: string, episodeNumber: number) =>
    request<StreamSource | { jobId: string; status: string; message: string }>(
      `/stream/source?anime=${encodeURIComponent(animeSlug)}&episode=${episodeNumber}&async=1`,
    ),

  /**
   * Entrada da watch page. O endpoint same-origin valida os identificadores e
   * permite cache CDN curto somente quando a fonte já está resolvida.
   */
  episodeStreamSourceAsync: async (
    animeSlug: string,
    episodeNumber: number,
    refresh = false,
    sourceId?: string | null,
  ) => {
    const source = sourceId ? `&sourceId=${encodeURIComponent(sourceId)}` : "";
    const response = await fetch(
      `/api/stream-source?anime=${encodeURIComponent(animeSlug)}&episode=${episodeNumber}${refresh ? "&refresh=1" : ""}${source}`,
      { credentials: "include" },
    );
    const data = await response.json().catch(() => null);
    if (!response.ok && response.status !== 202) {
      throw new ApiError(response.status, readErrorMessage(data));
    }
    return data as
      | StreamSource
      | {
          jobId: string;
          status: string;
          message?: string;
          availableSources?: StreamSource["availableSources"];
          selectedSourceId?: string | null;
        };
  },

  /**
   * Poll status de um job de extração assíncrona.
   * Retorna StreamSource quando completo, ou status while processing.
   */
  pollExtractionJob: (
    animeSlug: string,
    episodeNumber: number,
    jobId: string,
    signal?: AbortSignal,
  ) =>
    request<
      | StreamSource
      | { jobId: string; status: string; message?: string; error?: string }
    >(
      `/stream/source?anime=${encodeURIComponent(animeSlug)}&episode=${episodeNumber}&jobId=${encodeURIComponent(jobId)}`,
      { signal },
    ),

  /**
   * SSE para stream source em tempo real.
   * Retorna uma função de cleanup que fecha a conexão EventSource.
   * Suporta fallback automático: se SSE não for suportado ou falhar,
   * chama onTimeout para que o caller use polling.
   */
  streamSourceSSE: (
    animeSlug: string,
    episodeNumber: number,
    callbacks: {
      onSource: (source: StreamSource) => void;
      onFailed: (error: string) => void;
      onTimeout: () => void;
      onError: () => void;
    },
  ): (() => void) => {
    const url = `${API_URL}/stream/source/sse?anime=${encodeURIComponent(animeSlug)}&episode=${episodeNumber}`;
    let closed = false;

    try {
      const es = new EventSource(url);

      es.addEventListener("source", (e) => {
        if (closed) return;
        try {
          const source = JSON.parse(e.data) as StreamSource;
          callbacks.onSource(source);
          es.close();
        } catch {
          callbacks.onError();
          es.close();
        }
      });

      es.addEventListener("failed", (e) => {
        if (closed) return;
        try {
          const data = JSON.parse(e.data) as { error?: string };
          callbacks.onFailed(data.error ?? "Extração falhou");
          es.close();
        } catch {
          callbacks.onError();
          es.close();
        }
      });

      es.addEventListener("timeout", () => {
        if (closed) return;
        callbacks.onTimeout();
        es.close();
      });

      es.addEventListener("error", () => {
        if (closed) return;
        es.close();
        callbacks.onError();
      });

      return () => {
        closed = true;
        es.close();
      };
    } catch {
      // EventSource não suportado ou erro de construção
      callbacks.onError();
      return () => {};
    }
  },

  // --- Embed / Scrape (animefire proxy backend) ---
  embedProxyUrl: (targetUrl: string): string =>
    `${API_URL}/embed/proxy?url=${encodeURIComponent(targetUrl)}`,

  mediaProxyUrl: (targetUrl: string): string =>
    `${API_URL}/embed/media?url=${encodeURIComponent(targetUrl)}`,

  embedScrape: (targetUrl: string, source?: string) =>
    request<{ videos: string[]; iframes: string[] }>(
      `/embed/scrape?url=${encodeURIComponent(targetUrl)}` +
        (source ? `&source=${encodeURIComponent(source)}` : ""),
    ),

  // --- Admin (protegido ROLE=ADMIN) ---
  adminListBlogPosts: (page = 1, limit = 50, published?: boolean) =>
    request<Paginated<BlogPost>>(
      `/blog-posts?page=${page}&limit=${limit}${published == null ? "" : `&published=${published}`}`,
    ),

  adminGetBlogPost: (id: string) =>
    request<BlogPost>(`/blog-posts/${encodeURIComponent(id)}`),

  adminCreateBlogPost: async (dto: BlogPostInput) => {
    const post = await request<BlogPost>("/blog-posts", {
      method: "POST",
      body: JSON.stringify(dto),
    });
    await revalidateBlogCache();
    return post;
  },

  adminUpdateBlogPost: async (id: string, dto: Partial<BlogPostInput>) => {
    const post = await request<BlogPost>(
      `/blog-posts/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(dto),
      },
    );
    await revalidateBlogCache();
    return post;
  },

  adminDeleteBlogPost: async (id: string) => {
    const result = await request<{ message: string }>(
      `/blog-posts/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
      },
    );
    await revalidateBlogCache();
    return result;
  },

  adminListAnimes: (
    page = 1,
    limit = 50,
    search?: string,
    counts = true,
    issue?: AdminAnimeIssueFilter,
  ) =>
    request<
      Paginated<
        Anime & {
          _count: { episodes: number };
          brokenEpisodes?: number;
          catalogUnpublished?: boolean;
          anilistId?: number | null;
        }
      >
    >(
      `/admin/animes?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ""}${counts ? "" : "&counts=false"}${issue ? `&issue=${encodeURIComponent(issue)}` : ""}`,
    ),

  adminCreateAnime: (dto: {
    slug: string;
    title: string;
    synopsis?: string;
    coverImage?: string;
    bannerImage?: string;
    rating?: number;
    status?: string;
    /** @deprecated O backend detecta o áudio pelo título. */
    audio?: "LEGENDADO" | "DUBLADO";
    ageRating?: string;
    genreSlugs?: string[];
    aliases?: Array<{
      locale: "en" | "pt-BR";
      title: string;
      isPrimary?: boolean;
    }>;
  }) =>
    request<Anime>("/admin/anime", {
      method: "POST",
      body: JSON.stringify(dto),
    }),

  adminGetAnime: (slug: string) =>
    request<AdminAnimeDetail>(`/admin/anime/${slug}`),

  adminCreateExternalAnime: (
    url: string,
    title?: string,
    coverImage?: string,
  ) =>
    request<Anime & { externalUrl: string; externalSource: string }>(
      "/admin/anime/external",
      {
        method: "POST",
        body: JSON.stringify({ url, title, coverImage }),
      },
    ),

  adminUpdateAnime: (
    slug: string,
    dto: Partial<
      Pick<
        Anime,
        | "title"
        | "synopsis"
        | "coverImage"
        | "bannerImage"
        | "rating"
        | "status"
        | "ageRating"
        | "published"
        | "editorialSynopsis"
        | "editorialWhereToWatch"
        | "editorialDubbingInfo"
        | "editorialSeasonsInfo"
      >
    > & {
      genreSlugs?: string[];
      aliases?: Array<{
        locale: "en" | "pt-BR";
        title: string;
        isPrimary?: boolean;
      }>;
    },
  ) =>
    request<Anime>(`/admin/anime/${slug}`, {
      method: "PATCH",
      body: JSON.stringify(dto),
    }),

  adminDeleteAnime: (slug: string) =>
    request<{ message: string }>(`/admin/anime/${slug}`, {
      method: "DELETE",
    }),

  adminGetEpisode: (slug: string, number: number, season?: number) =>
    request<Episode & { anime: Anime }>(
      `/admin/episode/${slug}/${number}${season && season > 1 ? `?season=${season}` : ""}`,
    ),

  adminCreateEpisode: (
    slug: string,
    dto: {
      number: number;
      season?: number;
      title?: string;
      videoUrl?: string;
      embedUrl?: string;
      thumbnailUrl?: string;
      duration?: string;
    },
  ) =>
    request<Episode>(`/admin/episode/${slug}`, {
      method: "POST",
      body: JSON.stringify(dto),
    }),

  adminDeleteEpisode: (slug: string, number: number, season?: number) =>
    request<{ message: string }>(
      `/admin/episode/${slug}/${number}${season && season > 1 ? `?season=${season}` : ""}`,
      { method: "DELETE" },
    ),

  adminListGenres: () => request<Genre[]>(`/genre`),

  adminUpdateEpisode: (
    slug: string,
    number: number,
    dto: Partial<
      Pick<
        Episode,
        "title" | "videoUrl" | "thumbnailUrl" | "duration" | "embedUrl"
      >
    >,
    season?: number,
  ) =>
    request<Episode>(
      `/admin/episode/${slug}/${number}${season && season > 1 ? `?season=${season}` : ""}`,
      {
        method: "PATCH",
        body: JSON.stringify(dto),
      },
    ),

  adminImportAnime: (body: {
    anilistId?: number;
    search?: string;
    /** @deprecated O backend detecta o áudio pelo título. */
    audio?: "LEGENDADO" | "DUBLADO";
  }) =>
    request<Anime>("/admin/anime/import", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // --- Comments ---
  listAnimeComments: (animeId: string, page = 1, limit = 50) =>
    request<CommentItem[]>(
      `/comment/anime/${animeId}?page=${page}&limit=${limit}`,
    ),

  listEpisodeComments: (episodeId: string, page = 1, limit = 50) =>
    request<CommentItem[]>(
      `/comment/episode/${episodeId}?page=${page}&limit=${limit}`,
    ),

  createComment: (body: {
    content: string;
    animeId?: string;
    episodeId?: string;
    parentId?: string;
  }) =>
    request<CommentItem>(`/comment`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  editComment: (id: string, content: string) =>
    request<CommentItem>(`/comment/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    }),

  deleteComment: (id: string) =>
    request<CommentItem>(`/comment/${id}`, { method: "DELETE" }),

  toggleCommentLike: (id: string) =>
    request<ToggleLikeResponse>(`/comment/${id}/like`, { method: "POST" }),

  getCommentReplies: (id: string, page = 1, limit = 50) =>
    request<CommentRepliesResponse>(
      `/comment/${id}/replies?page=${page}&limit=${limit}`,
    ),

  // --- Rating ---
  rateAnime: (slug: string, score: number) =>
    request<Rating>(`/rating/${slug}`, {
      method: "POST",
      body: JSON.stringify({ score }),
    }),

  removeRating: (slug: string) =>
    request<{ message: string }>(`/rating/${slug}`, { method: "DELETE" }),

  getUserRating: (slug: string) => request<Rating | null>(`/rating/me/${slug}`),

  getRatingStats: (slug: string) =>
    request<RatingStats>(`/rating/stats/${slug}`),

  toggleFavorite: (slug: string) =>
    request<ToggleFavoriteResponse>(`/favorite/${slug}/toggle`, {
      method: "POST",
    }),

  listFavorites: (page = 1, limit = 24) =>
    request<Paginated<Anime>>(`/favorite?page=${page}&limit=${limit}`),

  checkFavorite: (slug: string) =>
    request<CheckFavoriteResponse>(`/favorite/${slug}/check`),

  updateProgress: (
    slug: string,
    episodeNumber: number,
    progress: number,
    duration?: number,
    completed?: boolean,
  ) =>
    request<{ watchCredited?: number } | null>(
      `/watch-history/${slug}/${episodeNumber}`,
      {
        method: "POST",
        body: JSON.stringify({ progress, duration, completed }),
      },
    ),

  getContinueWatching: (limit = 12, signal?: AbortSignal) =>
    request<ContinueWatchingItem[]>(
      `/watch-history/continue?limit=${limit}`,
      signal ? { signal } : undefined,
    ),

  getAnimeWatchHistory: (slug: string, signal?: AbortSignal) =>
    request<AnimeWatchHistoryEntry[]>(
      `/watch-history/anime/${encodeURIComponent(slug)}`,
      signal ? { signal } : undefined,
    ),

  getWatchHistory: (page = 1, limit = 24) =>
    request<Paginated<WatchHistoryItem>>(
      `/watch-history?page=${page}&limit=${limit}`,
    ),

  deleteWatchHistory: (slug: string, episodeNumber: number) =>
    request<{ message: string }>(`/watch-history/${slug}/${episodeNumber}`, {
      method: "DELETE",
    }),

  incrementViews: (slug: string, episodeNumber: number) =>
    request<{ message: string }>(`/episode/${slug}/${episodeNumber}/views`, {
      method: "POST",
    }),

  listNotifications: (
    page = 1,
    limit = 20,
    unread = false,
    signal?: AbortSignal,
    options?: { type?: string; groupBy?: "type" },
  ) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (unread) params.set("unread", "true");
    if (options?.type) params.set("type", options.type);
    if (options?.groupBy) params.set("groupBy", options.groupBy);
    return request<NotificationListResponse>(
      `/notification?${params.toString()}`,
      signal ? { signal } : undefined,
    );
  },

  markNotificationRead: (id: string) =>
    request<NotificationItem>(`/notification/${id}/read`, {
      method: "PATCH",
      keepalive: true,
    }),

  markAllNotificationsRead: () =>
    request<{ message: string }>(`/notification/read-all`, { method: "PATCH" }),

  // Aceita userName OU id — o backend resolve o identificador.
  getPublicProfile: (identifier: string) =>
    request<PublicUserProfile>(`/users/${identifier}`),

  // --- Public user endpoints (profile details, comments, ratings, favorites) ---
  // Rotas públicas ficam em /users/:id/* no backend (UsersController);
  // /user/* é o controller autenticado (me, avatar, profile-meta).
  getUserComments: (userId: string, page = 1, limit = 20) =>
    request<Paginated<CommentItem>>(
      `/users/${userId}/comments?page=${page}&limit=${limit}`,
    ),

  getUserRatings: (userId: string, page = 1, limit = 20) =>
    request<Paginated<UserRating>>(
      `/users/${userId}/ratings?page=${page}&limit=${limit}`,
    ),

  getUserFavorites: (userId: string, page = 1, limit = 24) =>
    request<Paginated<PublicFavoriteItem>>(
      `/users/${userId}/favorites?page=${page}&limit=${limit}`,
    ),

  getUserAnimeList: (
    identifier: string,
    page = 1,
    limit = 24,
    status?: string,
  ) =>
    request<Paginated<PublicAnimeListItem>>(
      `/users/${identifier}/anime-list?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}`,
    ),

  getUserActivity: (identifier: string, page = 1, limit = 20) =>
    request<Paginated<PublicActivityEvent>>(
      `/users/${identifier}/activity?page=${page}&limit=${limit}`,
    ),

  updateProfileMeta: (data: {
    avatar?: string;
    bio?: string;
    userName?: string;
    myAnimeList?: string;
  }) =>
    request<User>(`/user/me/profile-meta`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<User>(`/user/me/avatar`, {
      method: "POST",
      body: formData,
    });
  },

  deleteAvatar: () => request<User>(`/user/me/avatar`, { method: "DELETE" }),
  uploadProfileCover: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<User>(`/user/me/profile-cover`, {
      method: "POST",
      body: formData,
    });
  },
  deleteProfileCover: () =>
    request<User>(`/user/me/profile-cover`, { method: "DELETE" }),

  listProfileBackgrounds: () =>
    request<ProfileBackgroundOption[]>(`/users/profile-backgrounds`),
  setProfileBackground: (key: string | null) =>
    request<{ profileBackground: ProfileBackgroundOption | null }>(
      `/users/me/profile-background`,
      { method: "PATCH", body: JSON.stringify({ key }) },
    ),

  getRelatedAnime: (slug: string) => request<Anime[]>(`/anime/${slug}/related`),

  getAnimeStats: (slug: string) => request<AnimeStats>(`/anime/${slug}/stats`),

  // --- User Anime List (Watchlist) ---
  upsertAnimeList: (
    slug: string,
    body: {
      status?: "PLANNING" | "WATCHING" | "COMPLETED" | "ON_HOLD" | "DROPPED";
      episodesWatched?: number;
      score?: number;
      notes?: string;
      private?: boolean;
    },
  ) =>
    request(`/user-anime-list/${slug}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  removeAnimeList: (slug: string) =>
    request<{ message: string }>(`/user-anime-list/${slug}`, {
      method: "DELETE",
    }),

  listAnimeList: (page = 1, limit = 24, status?: string) =>
    request<Paginated<UserAnimeListItem>>(
      `/user-anime-list?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}`,
    ),

  checkAnimeList: (slug: string) =>
    request<{ inList: boolean; status?: string }>(
      `/user-anime-list/${slug}/check`,
    ),

  // --- Notification preferences ---
  getNotificationPreferences: () =>
    request<NotificationPreference[]>(`/notification/preferences`),

  updateNotificationPreference: (body: {
    typeId: string;
    channel: string;
    enabled: boolean;
  }) =>
    request<NotificationPreference>(`/notification/preferences`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  // --- Privacy settings ---
  getPrivacySettings: () => request<PrivacySettings>(`/settings/privacy`),

  updatePrivacySettings: (
    body: Partial<Omit<PrivacySettings, "privateAnimeLists">>,
  ) =>
    request<PrivacySettings>(`/settings/privacy`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  // --- Recommendations ---
  getRecommendations: (limit = 20) =>
    request<Anime[]>(`/recommendation/me?limit=${limit}`),

  getSimilar: (slug: string, limit = 12) =>
    request<Anime[]>(`/recommendation/similar/${slug}?limit=${limit}`),

  getBecauseYouWatched: (limit = 12) =>
    request<Anime[]>(`/recommendation/because-you-watched?limit=${limit}`),

  // --- Community: Anime requests ---
  listAnimeRequests: (page = 1, limit = 20, status?: string) =>
    request<Paginated<AnimeRequestItem>>(
      `/anime-requests?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}`,
    ),

  createAnimeRequest: (body: {
    title: string;
    alternativeTitle?: string;
    notes?: string;
  }) =>
    request<AnimeRequestItem>(`/anime-requests`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  voteAnimeRequest: (id: string) =>
    request<{ voted: boolean; voteCount: number }>(
      `/anime-requests/${id}/vote`,
      { method: "POST" },
    ),

  // --- Community: Site feedback ---
  listFeedback: (page = 1, limit = 20, type?: string, status?: string) =>
    request<Paginated<SiteFeedbackItem>>(
      `/feedback?page=${page}&limit=${limit}${type ? `&type=${type}` : ""}${status ? `&status=${status}` : ""}`,
    ),

  createFeedback: (body: {
    type: "SUGGESTION" | "BUG" | "REQUEST";
    title: string;
    description: string;
  }) => request(`/feedback`, { method: "POST", body: JSON.stringify(body) }),

  upvoteFeedback: (id: string) =>
    request(`/feedback/${id}/upvote`, { method: "POST" }),

  // --- Social: posts do feed ---
  createPost: (body: { content: string; animeId?: string }) =>
    request<SocialPost>("/social/posts", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getFeed: (page = 1, limit = 20, scope: "global" | "following" = "global") =>
    request<Paginated<FeedItem>>(
      `/social/feed?page=${page}&limit=${limit}&scope=${scope}`,
    ),

  getPost: (id: string) => request<SocialPost>(`/social/posts/${id}`),

  deletePost: (id: string) =>
    request<{ message: string }>(`/social/posts/${id}`, {
      method: "DELETE",
    }),

  togglePostLike: (id: string) =>
    request<{ liked: boolean }>(`/social/posts/${id}/like`, {
      method: "POST",
    }),

  getPostComments: (id: string, page = 1, limit = 20) =>
    request<Paginated<PostCommentItem>>(
      `/social/posts/${id}/comments?page=${page}&limit=${limit}`,
    ),

  createPostComment: (postId: string, content: string) =>
    request<PostCommentItem>(`/social/posts/${postId}/comments`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  sharePost: (id: string) =>
    request<{ shared: boolean; shareCount: number }>(
      `/social/posts/${id}/share`,
      { method: "POST" },
    ),

  // --- Social: follow ---
  toggleFollow: (userId: string) =>
    request<{ following: boolean }>(`/social/follow/${userId}`, {
      method: "POST",
    }),

  checkFollow: (userId: string) =>
    request<{ following: boolean }>(`/social/follow/check/${userId}`),

  getFollowing: (page = 1, limit = 20) =>
    request<Paginated<UserSearchResult>>(
      `/social/following?page=${page}&limit=${limit}`,
    ),

  /** Lista pública de seguidores de um usuário (perfil público). */
  getFollowers: (userId: string, page = 1, limit = 20) =>
    request<Paginated<UserSearchResult>>(
      `/social/followers/${userId}?page=${page}&limit=${limit}`,
    ),

  /** Lista pública de quem um usuário segue (perfil público). */
  getFollowingForUser: (userId: string, page = 1, limit = 20) =>
    request<Paginated<UserSearchResult>>(
      `/social/following/${userId}?page=${page}&limit=${limit}`,
    ),

  // --- Social: diretório de usuários ---
  searchUsers: (params: {
    search?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.sort) qs.set("sort", params.sort);
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    return request<Paginated<UserSearchResult>>(`/users?${qs.toString()}`);
  },

  // --- Community Lists ("Listas") ---
  listCommunityLists: (params: { page?: number; limit?: number; sort?: string; q?: string; tag?: string; type?: string; author?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.sort) sp.set("sort", params.sort);
    if (params.q) sp.set("q", params.q);
    if (params.tag) sp.set("tag", params.tag);
    if (params.type) sp.set("type", params.type);
    if (params.author) sp.set("author", params.author);
    const qs = sp.toString();
    return request<import("@/types").CommunityListListResponse>(`/community-lists${qs ? `?${qs}` : ""}`);
  },
  getCommunityList: (slug: string) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}`),
  getUserCommunityLists: (userName: string, page = 1, limit = 20) =>
    request<import("@/types").CommunityListListResponse>(`/community-lists/user/${encodeURIComponent(userName)}?page=${page}&limit=${limit}`),
  getMyCommunityLists: (page = 1, limit = 20) =>
    request<import("@/types").CommunityListListResponse>(`/community-lists/me?page=${page}&limit=${limit}`),
  createCommunityList: (body: { title: string; description?: string; isPublic?: boolean; isCollaborative?: boolean; tags?: string[] }) =>
    request<import("@/types").CommunityListSummary>(`/community-lists`, { method: "POST", body: JSON.stringify(body) }),
  updateCommunityList: (slug: string, body: { title?: string; description?: string; isPublic?: boolean; isCollaborative?: boolean; tags?: string[] }) =>
    request<import("@/types").CommunityListSummary>(`/community-lists/${encodeURIComponent(slug)}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteCommunityList: (slug: string) =>
    request<{ ok: boolean }>(`/community-lists/${encodeURIComponent(slug)}`, { method: "DELETE" }),
  addCommunityListItem: (slug: string, body: { animeId: string; note?: string }) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}/items`, { method: "POST", body: JSON.stringify(body) }),
  removeCommunityListItem: (slug: string, itemId: string) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}/items/${encodeURIComponent(itemId)}`, { method: "DELETE" }),
  reorderCommunityListItems: (slug: string, itemIds: string[]) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}/reorder`, { method: "POST", body: JSON.stringify({ itemIds }) }),
  toggleCommunityListLike: (slug: string) =>
    request<{ liked: boolean; likesCount?: number }>(`/community-lists/${encodeURIComponent(slug)}/like`, { method: "POST" }),
  toggleCommunityListSave: (slug: string) =>
    request<{ saved: boolean; savesCount?: number }>(`/community-lists/${encodeURIComponent(slug)}/save`, { method: "POST" }),
  editCommunityNote: (slug: string, id: string, note: string) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}/items/${encodeURIComponent(id)}`, {method:"PATCH", body:JSON.stringify({note})}),
  addCommunityListCollaborator: (slug: string, userName: string) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}/collaborators`, { method: "POST", body: JSON.stringify({ userName }) }),
  removeCommunityListCollaborator: (slug: string, userId: string) =>
    request<import("@/types").CommunityListDetail>(`/community-lists/${encodeURIComponent(slug)}/collaborators/${encodeURIComponent(userId)}`, { method: "DELETE" }),

  // --- Moderation ---
  createReport: (body: {
    targetType: "COMMENT" | "ROOM_MESSAGE" | "USER" | "ANIME" | "EPISODE";
    targetId: string;
    reason:
      | "SPAM"
      | "HARASSMENT"
      | "NSFW"
      | "SPOILER"
      | "ILLEGAL"
      | "VIDEO_NOT_LOADING"
      | "WRONG_AUDIO_SUBTITLE"
      | "WRONG_EPISODE"
      | "OTHER";
    notes?: string;
  }) => request(`/report`, { method: "POST", body: JSON.stringify(body) }),

  // --- Admin moderation ---
  adminListReports: (
    page = 1,
    limit = 20,
    status?: string,
    targetType?: string,
    reason?: string,
  ) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (status) params.set("status", status);
    if (targetType) params.set("targetType", targetType);
    if (reason) params.set("reason", reason);
    return request<ReportListResponse>(`/admin/reports?${params.toString()}`);
  },

  adminResolveReport: (id: string, moderationNote?: string) =>
    request<ReportItem>(`/admin/reports/${id}/resolve`, {
      method: "PATCH",
      body: JSON.stringify({ moderationNote }),
    }),

  adminDismissReport: (id: string, moderationNote?: string) =>
    request<ReportItem>(`/admin/reports/${id}/dismiss`, {
      method: "PATCH",
      body: JSON.stringify({ moderationNote }),
    }),

  adminModerateUser: (
    userId: string,
    body: {
      actionType: "WARN" | "MUTE" | "BAN" | "DELETE_CONTENT";
      reason?: string;
      hours?: number;
    },
  ) =>
    request<ModerationActionItem>(`/admin/users/${userId}/moderate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  adminDeleteComment: (id: string) =>
    request<{ message: string }>(`/admin/comments/${id}`, { method: "DELETE" }),

  // --- Admin: dashboard ---
  adminGetDashboardStats: () =>
    request<AdminDashboardStats>(`/settings/admin/dashboard`),

  // --- Admin: user management ---
  adminListUsers: (page = 1, limit = 20, search?: string) =>
    request<Paginated<AdminUserListItem>>(
      `/settings/admin/users?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
    ),

  adminGetUser: (id: string) =>
    request<AdminUserDetail>(`/settings/admin/users/${id}`),

  adminDeleteUser: (id: string) =>
    request<{ message: string }>(`/settings/admin/users/${id}`, {
      method: "DELETE",
    }),

  adminUpdateUserRole: (id: string, role: "USER" | "ADMIN" | "SUPERADMIN") =>
    request<AdminUserListItem>(`/settings/admin/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),

  // --- Admin: posts moderation ---
  adminListPosts: (page = 1, limit = 20, status?: string) =>
    request<Paginated<AdminPostItem>>(
      `/admin/posts?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}`,
    ),

  adminHidePost: (id: string) =>
    request<{ message: string }>(`/admin/posts/${id}/hide`, {
      method: "PATCH",
    }),

  adminDeletePost: (id: string) =>
    request<{ message: string }>(`/admin/posts/${id}`, {
      method: "DELETE",
    }),

  // --- Admin: anime requests ---
  adminUpdateAnimeRequest: (
    id: string,
    status: FeedbackStatus,
    adminNote?: string,
  ) =>
    request<AnimeRequestItem>(`/admin/anime-requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, adminNote }),
    }),

  // --- Admin: site feedback ---
  adminUpdateFeedback: (
    id: string,
    status: FeedbackStatus,
    adminNote?: string,
  ) =>
    request<SiteFeedbackItem>(`/admin/feedback/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, adminNote }),
    }),

  // --- Admin: site settings ---
  getPublicSettings: () => request<PublicSettings>(`/settings/public`),

  adminGetSiteSettings: () => request<SiteSettings>(`/settings/site`),

  adminUpdateSiteSettings: (body: UpdateSiteSettings) =>
    request<SiteSettings>(`/settings/site`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  getCurrentSeasonalEvent: () => request<SeasonalEventResponse>("/seasonal-events/current"),
  voteSeasonalEvent: (category: string, optionKey: string) =>
    request<SeasonalEventResponse>("/seasonal-events/vote", {
      method: "POST",
      body: JSON.stringify({ category, optionKey }),
    }),

  // --- Clubes de Anime ---
  listAnimeClubs: () => request<AnimeClubSummary[]>("/anime-clubs"),
  getAnimeClub: (slug: string) => request<AnimeClubSummary>(`/anime-clubs/${encodeURIComponent(slug)}`),
  createAnimeClub: (body: { listSlug: string; animeSlug: string; firstMeetingAt: string }) =>
    request<AnimeClubSummary>("/anime-clubs", { method: "POST", body: JSON.stringify(body) }),
  getClubDiscussion: (slug: string, episode: number) =>
    request<ClubDiscussionMessage[]>(`/anime-clubs/${encodeURIComponent(slug)}/episodes/${episode}/discussion`),
  postClubDiscussion: (slug: string, episode: number, content: string) =>
    request<ClubDiscussionMessage>(`/anime-clubs/${encodeURIComponent(slug)}/episodes/${episode}/discussion`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  // --- Rooms (watch party) ---
  getRoomLobby: (animeSlug?: string) =>
    request<RoomLobbyResponse>(
      animeSlug
        ? `/room?animeSlug=${encodeURIComponent(animeSlug)}`
        : `/room`,
    ),

  getRoomHistory: (limit = 10) =>
    request<RoomSummary[]>(`/room/history?limit=${limit}`),

  createRoom: (body: {
    isPublic?: boolean;
    scheduledAt?: string;
    animeSlug: string;
    episodeNumber: number;
    maxParticipants?: number;
    controlLocked?: boolean;
    initialQueue?: number[];
    inviteTtlHours?: number;
  }) =>
    request<RoomInfo>(`/room`, { method: "POST", body: JSON.stringify(body) }),

  getRoom: (slug: string, invite?: string) =>
    request<RoomInfo>(
      `/room/${encodeURIComponent(slug)}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`,
    ),

  updateRoomSchedule: (
    slug: string,
    body: { scheduledAt?: string; isPublic?: boolean; startNow?: boolean },
  ) =>
    request<RoomInfo>(`/room/${encodeURIComponent(slug)}/schedule`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  startRoom: (slug: string) =>
    request<RoomInfo>(`/room/${encodeURIComponent(slug)}/start`, {
      method: "POST",
    }),

  endRoom: (slug: string) =>
    request<RoomInfo>(`/room/${encodeURIComponent(slug)}/end`, {
      method: "POST",
    }),

  createRoomInvite: (slug: string, ttlHours = 24) =>
    request<RoomInviteResponse>(`/room/${encodeURIComponent(slug)}/invite`, {
      method: "POST",
      body: JSON.stringify({ ttlHours }),
    }),

  revokeRoomInvite: (slug: string) =>
    request<{ revoked: boolean; revokedAt: string; version: number }>(
      `/room/${encodeURIComponent(slug)}/invite`,
      { method: "DELETE" },
    ),

  updateRoomVisibility: (slug: string, isPublic: boolean) =>
    request<{ id: string; slug: string; isPublic: boolean }>(
      `/room/${encodeURIComponent(slug)}/visibility`,
      { method: "PATCH", body: JSON.stringify({ isPublic }) },
    ),

  toggleRoomLock: (slug: string, locked: boolean) =>
    request<{ id: string; slug: string; controlLocked: boolean }>(
      `/room/${encodeURIComponent(slug)}/lock`,
      { method: "PATCH", body: JSON.stringify({ locked }) },
    ),

  transferRoomHost: (slug: string, targetUserId: string) =>
    request<{
      roomId: string;
      slug: string;
      previousHostId: string;
      newHostId: string;
    }>(`/room/${encodeURIComponent(slug)}/transfer-host`, {
      method: "POST",
      body: JSON.stringify({ targetUserId }),
    }),

  saveRoomProgress: (slug: string, episodeNumber: number, progressSec: number) =>
    request<unknown>(`/room/${encodeURIComponent(slug)}/progress`, {
      method: "PATCH",
      body: JSON.stringify({ episodeNumber, progressSec }),
    }),

  getRoomMessages: (slug: string, invite?: string) =>
    request<RoomMessageItem[]>(
      `/room/${encodeURIComponent(slug)}/messages${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`,
    ),

  createRoomGuestSession: (slug: string, nickname: string, inviteToken?: string) =>
    request<{ guestToken: string; guest: { id: string; name: string; isGuest: true }; expiresInMs: number }>(
      `/room/${encodeURIComponent(slug)}/guest`,
      { method: "POST", body: JSON.stringify({ nickname, ...(inviteToken ? { inviteToken } : {}) }) },
    ),

  deleteRoom: (slug: string) =>
    request<{ message: string }>(`/room/${encodeURIComponent(slug)}`, {
      method: "DELETE",
    }),

  // --- Admin: audit (SUPERADMIN) ---
  adminGetSensitiveAccess: (
    resourceType = "User",
    days = 7,
    signal?: AbortSignal,
  ) =>
    request<AuditLogItem[]>(
      `/admin/audit/sensitive-access?resourceType=${encodeURIComponent(resourceType)}&days=${days}`,
      signal ? { signal } : undefined,
    ),

  adminGetMutationLogs: (days = 7, signal?: AbortSignal) =>
    request<AuditLogItem[]>(
      `/admin/audit/mutations?days=${days}`,
      signal ? { signal } : undefined,
    ),

  // --- Admin: watchtower (SUPERADMIN) ---
  watchtowerStatus: (signal?: AbortSignal) =>
    request<WatchtowerStatus>(
      `/admin/watchtower/status`,
      signal ? { signal } : undefined,
    ),

  watchtowerCheck: (slug: string) =>
    request<{ anime: string; enqueued: number }>(
      `/admin/watchtower/check/${encodeURIComponent(slug)}`,
      { method: "POST" },
    ),

  watchtowerRetryJob: (id: string) =>
    request<{ ok: boolean }>(`/admin/watchtower/jobs/${id}/retry`, {
      method: "POST",
    }),

  watchtowerPause: (paused: boolean) =>
    request<{ paused: boolean }>(`/admin/watchtower/pause`, {
      method: "POST",
      body: JSON.stringify({ paused }),
    }),

  watchtowerJobStatus: (id: string, signal?: AbortSignal) =>
    request<{
      id: string;
      type: string;
      status: "PENDING" | "RUNNING" | "DONE" | "FAILED" | "DEAD";
      lastError: string | null;
      updatedAt: string;
    }>(`/admin/watchtower/jobs/${encodeURIComponent(id)}`, signal ? { signal } : undefined),

  watchtowerReextractEpisode: (slug: string, number: number, season = 1) =>
    request<{ jobId: string | null; dedupeKey: string; status: string }>(
      `/admin/watchtower/episodes/${encodeURIComponent(slug)}/${number}/reextract${season > 1 ? `?season=${season}` : ""}`,
      { method: "POST" },
    ),

  watchtowerFixAnime: (
    slug: string,
    body?: {
      mode?: "scan" | "repair" | "both";
      episodeNumber?: number;
      season?: number;
    },
  ) =>
    request<{ anime: string; scanQueued: boolean; repairEnqueued: number }>(
      `/admin/watchtower/animes/${encodeURIComponent(slug)}/fix`,
      { method: "POST", body: JSON.stringify(body ?? { mode: "both" }) },
    ),

  watchtowerToggleSource: (id: string, disabled: boolean) =>
    request<{ sourceId: string; disabled: boolean }>(
      `/admin/watchtower/sources/${id}/toggle`,
      { method: "POST", body: JSON.stringify({ disabled }) },
    ),

  watchtowerDiscover: () =>
    request<{ queued: true } | { created: number }>(`/admin/watchtower/discover?queue=true`, {
      method: "POST",
    }),

  watchtowerRepair: () =>
    request<{ enqueued: number }>(`/admin/watchtower/repair`, {
      method: "POST",
    }),

  watchtowerScanAll: (force = false) =>
    request<{ scanned: number; enqueued: number }>(
      `/admin/watchtower/scan-all`,
      { method: "POST", body: JSON.stringify({ force }) },
    ),

  watchtowerBackfillAnilist: () =>
    request<{ matched: number }>(`/admin/watchtower/backfill-anilist`, {
      method: "POST",
    }),

  watchtowerSyncSchedules: (afterId?: string) =>
    request<{ synced: { synced: number; continued: boolean; nextAfterId: string | null } }>(
      `/admin/watchtower/sync-schedules`,
      { method: "POST", body: JSON.stringify({ afterId }) },
    ),

  watchtowerListReconciliations: (params?: {
    status?: "PENDING" | "APPROVED" | "REJECTED";
    provider?: "ANILIST" | "MAL" | "TMDB";
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.provider) qs.set("provider", params.provider);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<WatchtowerReconciliationListResponse>(
      `/admin/watchtower/reconciliations${suffix}`,
    );
  },

  watchtowerResolveLocalReconciliation: (
    reviewId: string,
    candidateAnimeId: string,
  ) =>
    request<{
      review: WatchtowerReconciliationItem;
      targetAnimeId: string;
      targetSlug: string;
    }>(
      `/admin/watchtower/reconciliations/${encodeURIComponent(reviewId)}/resolve-local`,
      {
        method: "POST",
        body: JSON.stringify({ candidateAnimeId }),
      },
    ),

  watchtowerRejectReconciliation: (reviewId: string, reason?: string) =>
    request<WatchtowerReconciliationItem>(
      `/admin/watchtower/reconciliations/${encodeURIComponent(reviewId)}/reject`,
      {
        method: "POST",
        body: JSON.stringify(reason ? { reason } : {}),
      },
    ),

  // --- Admin: create genre ---
  adminCreateGenre: (body: { slug: string; name: string }) =>
    request<Genre>(`/admin/genre`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // --- Admin: profile backgrounds ---
  adminListProfileBackgrounds: () =>
    request<AdminProfileBackground[]>(`/admin/profile-backgrounds`),
  adminCreateProfileBackground: (body: CreateProfileBackgroundInput) =>
    request<AdminProfileBackground>(`/admin/profile-backgrounds`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateProfileBackground: (
    id: string,
    body: UpdateProfileBackgroundInput,
  ) =>
    request<AdminProfileBackground>(
      `/admin/profile-backgrounds/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      },
    ),
  adminDeleteProfileBackground: (id: string) =>
    request<{ deleted?: boolean; disabled?: boolean; message?: string }>(
      `/admin/profile-backgrounds/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    ),

  adminListGachaCards: (
    page = 1,
    limit = 48,
    search?: string,
    rarity?: string,
    animeId?: string,
    status?: string,
    source?: string,
  ) =>
    request<Paginated<AdminGachaCard>>(
      `/gacha/admin/cards?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ""}${rarity ? `&rarity=${rarity}` : ""}${animeId ? `&animeId=${encodeURIComponent(animeId)}` : ""}${status ? `&status=${status}` : ""}${source ? `&source=${source}` : ""}`,
    ),
  adminCreateGachaCard: (body: {
    name: string;
    image?: string;
    imageHidden?: boolean;
    rarity: string;
    animeId: string;
    source?: "MAL" | "MANUAL";
    variantName?: string;
    variantType?: string;
  }) =>
    request<AdminGachaCard>(`/gacha/admin/cards`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateGachaCard: (
    id: string,
    body: {
      name?: string;
      image?: string;
      imageHidden?: boolean;
      rarity?: string;
      animeId?: string;
      status?: string;
      variantName?: string;
      variantType?: string;
      reason?: string;
    },
  ) =>
    request<AdminGachaCard>(`/gacha/admin/cards/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminPublishGachaCard: (id: string) =>
    request<AdminGachaCard>(`/gacha/admin/cards/${id}/publish`, {
      method: "POST",
    }),
  adminArchiveGachaCard: (id: string) =>
    request<AdminGachaCard>(`/gacha/admin/cards/${id}/archive`, {
      method: "POST",
    }),
  adminDeleteGachaCard: (id: string, reason?: string) =>
    request<{ success: boolean; id: string }>(`/gacha/admin/cards/${id}`, {
      method: "DELETE",
      body: reason ? JSON.stringify({ reason }) : undefined,
    }),
  adminBulkDeleteGachaCards: (cardIds: string[], reason?: string) =>
    request<{ deletedCount: number }>(`/gacha/admin/cards/bulk-delete`, {
      method: "POST",
      body: JSON.stringify({ cardIds, reason }),
    }),
  adminBulkStatusGachaCards: (
    cardIds: string[],
    status: string,
    reason?: string,
  ) =>
    request<{ updatedCount: number }>(`/gacha/admin/cards/bulk-status`, {
      method: "POST",
      body: JSON.stringify({ cardIds, status, reason }),
    }),
  adminBulkCreateGachaCards: (
    cards: Array<{
      name: string;
      image: string;
      imageHidden?: boolean;
      rarity: string;
      animeId: string;
      variantName?: string;
    }>,
  ) =>
    request<{ createdCount: number; cards: AdminGachaCard[] }>(
      `/gacha/admin/cards/bulk-create`,
      {
        method: "POST",
        body: JSON.stringify({ cards }),
      },
    ),
  adminBulkUpdateGachaCards: (
    cardIds: string[],
    updates: {
      animeId?: string;
      rarity?: string;
      imageHidden?: boolean;
      reason?: string;
    },
  ) =>
    request<{ updatedCount: number }>(`/gacha/admin/cards/bulk-update`, {
      method: "POST",
      body: JSON.stringify({ cardIds, ...updates }),
    }),
  adminListGachaCardSets: () =>
    request<AdminGachaCardSet[]>(`/gacha/admin/sets`),
  adminListUserCards: (userId: string, page = 1, limit = 50) =>
    request<Paginated<GachaPull>>(
      `/gacha/admin/users/${userId}/cards?page=${page}&limit=${limit}`,
    ),
  adminGrantUserCard: (
    userId: string,
    body: {
      cardId?: string;
      rarity?: string;
      foil?: string;
      condition?: string;
      random?: boolean;
    },
  ) =>
    request<GachaPull>(`/gacha/admin/users/${userId}/cards`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminDeleteUserCard: (id: string) =>
    request<AdminGachaCard>(`/gacha/admin/user-cards/${id}`, {
      method: "DELETE",
    }),
  adminSetUserCardValue: (
    id: string,
    body: { value: number | null; reason: string },
  ) =>
    request<GachaPull>(`/gacha/admin/user-cards/${id}/value`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminResetGachaRoll: (userId: string) =>
    request<{ count: number }>(`/gacha/admin/users/${userId}/reset-roll`, {
      method: "POST",
    }),
  adminGetGachaPoints: (userId: string) =>
    request<GachaPointsBalance>(
      `/gacha/admin/users/${encodeURIComponent(userId)}/gacha-points`,
    ),
  adminAdjustGachaPoints: (
    userId: string,
    body: {
      action: GachaPointsAdjustmentAction;
      amount: number;
      target: GachaPointsAdjustmentTarget;
      reason: string;
    },
  ) =>
    request<GachaPointsAdjustmentResult>(
      `/gacha/admin/users/${encodeURIComponent(userId)}/gacha-points-adjustment`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  adminResetGachaPoints: (userId: string, reason: string) =>
    request<GachaPointsResetResult>(
      `/gacha/admin/users/${encodeURIComponent(userId)}/gacha-points-reset`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      },
    ),
  adminResetGachaRanking: () =>
    request<GachaRankingResetResult>(`/gacha/admin/gacha-ranking-reset`, {
      method: "POST",
    }),

  // --- Gacha ---
  gachaRollAnimation: () =>
    request<Partial<RollAnimConfig>>("/gacha/anim-config"),

  gachaStatus: () => request<GachaStatus>(`/gacha/status`),

  gachaPoints: (page = 1, limit = 20) =>
    request<GachaPointsPage>(`/gacha/points?page=${page}&limit=${limit}`),

  gachaShop: () => request<GachaShop>(`/gacha/shop`),

  gachaReroll: (body: {
    userCardId: string;
    useProtection?: boolean;
    operationId: string;
  }) =>
    request<GachaPull>(`/gacha/reroll`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaApplyRanking: (body: { userCardId: string }) =>
    request<GachaPull>(`/gacha/apply-ranking`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaBurn: (body: { userCardId: string }) =>
    request<{
      burned: string;
      payout: number;
      fragments: { foil: GachaFoil; quantity: number } | null;
    }>(`/gacha/burn`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaCrystals: (page = 1, limit = 20) =>
    request<CrystalPage>(`/gacha/crystals?page=${page}&limit=${limit}`),
  gachaRedeemCode: (code: string) =>
    request<{ crystals: number; balance: number; items?: GachaItemAmount[] }>(
      `/gacha/crystals/redeem`,
      {
        method: "POST",
        body: JSON.stringify({ code }),
      },
    ),
  adminCrystalCodes: () =>
    request<GachaRewardCode[]>(`/gacha/admin/crystal-codes`),
  adminGetCrystalCode: (id: string) =>
    request(`/gacha/admin/crystal-codes/${id}`),
  adminCreateCrystalCode: (body: GachaRewardCodeInput) =>
    request<GachaRewardCode>("/gacha/admin/crystal-codes", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminCreateCrystalCodeBatch: (
    body: GachaRewardCodeInput & { count: number },
  ) =>
    request<GachaRewardCode[]>("/gacha/admin/crystal-codes/batch", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateCrystalCode: (id: string, body: GachaRewardCodeInput) =>
    request<GachaRewardCode>(`/gacha/admin/crystal-codes/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  adminToggleCrystalCode: (id: string, active: boolean) =>
    request(`/gacha/admin/crystal-codes/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }),
  adminDeleteCrystalCode: (id: string) =>
    request(`/gacha/admin/crystal-codes/${id}`, { method: "DELETE" }),

  gachaDailyBonus: () =>
    request<{ balance: number; claimed: number }>(`/gacha/crystals/daily`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  gachaItemCatalog: () =>
    request<GachaCatalogItem[]>("/gacha/economy/items/catalog"),
  gachaBuyEssence: (body: {
    operationId: string;
    itemId: GachaEssenceKind;
    quantity?: number;
  }) =>
    request("/gacha/economy/essences/buy", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaUseEssence: (body: { operationId: string; itemId: GachaEssenceKind }) =>
    request<{ pull: GachaPull }>("/gacha/essences/use", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyInventory: () => request<GachaEconomyInventory>("/gacha/economy"),
  gachaEconomyCraftGem: (body: { foil: GachaFoil; operationId: string }) =>
    request<GachaEconomyInventory>("/gacha/economy/gems/craft", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyApplyGem: (body: {
    foil: GachaFoil;
    userCardId: string;
    operationId: string;
  }) =>
    request<GachaPullResponse>("/gacha/economy/gems/apply", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyFoilExtractPreview: (userCardId: string) =>
    request<GachaFoilExtractPreview>(
      `/gacha/economy/gems/extract/preview/${encodeURIComponent(userCardId)}`,
    ),
  gachaEconomyExtractFoil: (body: {
    operationId: string;
    userCardId: string;
  }) =>
    request<GachaFoilExtractResult>("/gacha/economy/gems/extract", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyBuyItem: (body: {
    operationId: string;
    kind: GachaItemKind;
    quantity: number;
  }) =>
    request("/gacha/economy/items/buy", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyConvertItem: (body: {
    operationId: string;
    kind: GachaStoneItemKind;
    quantity: number;
  }) =>
    request("/gacha/economy/items/convert", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyCraftItem: (body: {
    operationId: string;
    kind: GachaStoneItemKind;
    quantity: number;
  }) =>
    request<{
      kind: GachaStoneItemKind;
      quantity: number;
      shards: number;
    }>("/gacha/economy/items/craft", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyUseItem: (body: {
    operationId: string;
    kind: GachaStoneItemKind;
    userCardId: string;
  }) =>
    request<{
      userCardId: string;
      condition: number;
      conditionLabel: string;
      value: number;
    }>("/gacha/economy/items/use", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyDaily: () =>
    request<{ claimed: number; day: string }>("/gacha/economy/daily", {
      method: "POST",
    }),
  gachaEconomyWeekly: () =>
    request("/gacha/economy/weekly", { method: "POST" }),
  gachaEconomyBuyKey: () => request("/gacha/economy/keys", { method: "POST" }),
  gachaEconomyBuyBox: (tier: GachaBoxTier) =>
    request("/gacha/economy/boxes", {
      method: "POST",
      body: JSON.stringify({ tier }),
    }),
  gachaEconomyOpenBox: (tier: GachaBoxTier) =>
    request<{ reward: Record<string, unknown> }>("/gacha/economy/boxes/open", {
      method: "POST",
      body: JSON.stringify({ tier }),
    }),
  gachaEconomyUseReset: () =>
    request("/gacha/economy/spin-reset", { method: "POST" }),
  gachaEconomyUseAmpulheta: (operationId: string) =>
    request<{ used: boolean; inventory: GachaEconomyInventory }>(
      "/gacha/economy/ampulheta/use",
      {
        method: "POST",
        body: JSON.stringify({ operationId }),
      },
    ),
  gachaRewardsHub: () => request<GachaRewardsHubResponse>("/gacha/roulette"),
  gachaSpinRoulette: (operationId: string) =>
    request<GachaRouletteSpinResult>("/gacha/roulette/spin", {
      method: "POST",
      body: JSON.stringify({ operationId }),
    }),
  adminGachaRoulette: (
    page = 1,
    limit = 25,
    search?: string,
    category?: string,
  ) => {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (search) qs.set("search", search);
    if (category) qs.set("category", category);
    return request<AdminGachaRouletteResponse>(
      `/gacha/admin/roulette?${qs.toString()}`,
    );
  },
  adminUpdateGachaRouletteConfig: (body: {
    enabled?: boolean;
    spinDropChance?: number;
    prizes?: Array<{
      id: string;
      label: string;
      category: GachaRoulettePrizeCategory;
      itemId?: string | null;
      quantity: number;
      weight: number;
      enabled: boolean;
    }>;
    reason?: string;
  }) =>
    request("/gacha/admin/roulette/config", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminGrantRouletteSpins: (
    userId: string,
    body: { amount: number; reason: string },
  ) =>
    request<{ userId: string; rouletteSpins: number; delta: number }>(
      `/gacha/admin/users/${encodeURIComponent(userId)}/roulette-spins`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  gachaEconomyListings: (itemType: "CARD" | "SKIN" | "ITEM", page = 1) =>
    request<GachaEconomyPage<GachaEconomyListingItem>>(
      `/gacha/economy/market/listings?itemType=${itemType}&page=${page}&limit=24`,
    ),
  gachaEconomyMyListings: (page = 1, itemType?: "CARD" | "SKIN" | "ITEM") =>
    request<GachaEconomyPage<GachaEconomyListingItem>>(
      `/gacha/economy/market/listings/mine?page=${page}&limit=50${itemType ? `&itemType=${itemType}` : ""}`,
    ),
  gachaEconomyMyOrders: (page = 1) =>
    request<GachaEconomyPage<GachaEconomyOrder>>(
      `/gacha/economy/market/orders/mine?page=${page}&limit=50`,
    ),
  gachaEconomyMyMarketOffers: () =>
    request<GachaMarketOffer[]>("/gacha/economy/market/offers/mine"),
  gachaEconomyCreateMarketOffer: (body: {
    itemType: "CARD" | "SKIN" | "ITEM";
    items?: GachaItemAmount[];
    listingId: string;
    crystals?: number;
    offeredUserCardIds?: string[];
  }) =>
    request<{ id: string; status: string; expiresAt: string }>(
      "/gacha/economy/market/offers",
      { method: "POST", body: JSON.stringify(body) },
    ),
  gachaEconomyAcceptMarketOffer: (id: string) =>
    request(`/gacha/economy/market/offers/${encodeURIComponent(id)}/accept`, {
      method: "POST",
    }),
  gachaEconomyDeclineMarketOffer: (id: string) =>
    request(`/gacha/economy/market/offers/${encodeURIComponent(id)}/decline`, {
      method: "POST",
    }),
  gachaEconomyCancelMarketOffer: (id: string) =>
    request(`/gacha/economy/market/offers/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
    }),
  gachaEconomyCreateOrder: (body: {
    itemType: "CARD" | "SKIN";
    itemId: string;
    price: number;
    foil?: "NORMAL" | "HOLO" | "GOLD" | "INK" | "PRISM";
    condition?: string;
    maxEdition?: number;
  }) =>
    request<GachaEconomyOrder>("/gacha/economy/market/orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyCancelOrder: (id: string) =>
    request(`/gacha/economy/market/orders/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
    }),
  gachaEconomyCreateSkinListing: (userSkinId: string, price: number) =>
    request("/gacha/economy/market/skins/listings", {
      method: "POST",
      body: JSON.stringify({ userSkinId, price }),
    }),
  gachaEconomyCreateCardListing: (userCardId: string, price: number) =>
    request("/gacha/economy/market/cards/listings", {
      method: "POST",
      body: JSON.stringify({ userCardId, price }),
    }),
  gachaEconomyCreateItemListing: (body: {
    itemId: string;
    quantity: number;
    price: number;
  }) =>
    request("/gacha/economy/market/items", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  gachaEconomyBuyListing: (itemType: "CARD" | "SKIN" | "ITEM", id: string) =>
    request(
      itemType === "ITEM"
        ? `/gacha/economy/market/items/${encodeURIComponent(id)}/buy`
        : `/gacha/economy/market/${itemType === "CARD" ? "cards" : "skins"}/listings/${encodeURIComponent(id)}/buy`,
      { method: "POST" },
    ),
  gachaEconomyCancelListing: (itemType: "CARD" | "SKIN" | "ITEM", id: string) =>
    request(
      itemType === "ITEM"
        ? `/gacha/economy/market/items/${encodeURIComponent(id)}/cancel`
        : `/gacha/economy/market/${itemType === "CARD" ? "cards" : "skins"}/listings/${encodeURIComponent(id)}/cancel`,
      { method: "POST" },
    ),
  gachaEconomyHistory: (itemType: "CARD" | "SKIN" | "ITEM", itemId: string) =>
    request<GachaMarketHistory>(
      `/gacha/economy/market/history?type=${itemType}&itemId=${encodeURIComponent(itemId)}`,
    ),
  gachaEconomyMission: () =>
    request<GachaMarketMission>("/gacha/economy/market/mission"),
  gachaEconomyVisitMarket: () =>
    request<GachaMarketMission>("/gacha/economy/market/visit", {
      method: "POST",
    }),
  gachaEconomyClaimMission: () =>
    request("/gacha/economy/market/mission/claim", { method: "POST" }),
  gachaNightMarketStatus: () =>
    request<{ open: boolean; periodStart: string | null }>(
      "/gacha/economy/night-market/status",
    ),
  gachaEconomyShop: () => request<GachaEconomyOffer[]>("/gacha/economy/shop"),
  gachaEconomyRevealOffer: (id: string) =>
    request<{ offerId: string; revealed: boolean }>(
      `/gacha/economy/shop/${encodeURIComponent(id)}/reveal`,
      { method: "POST" },
    ),
  gachaEconomyBuyOffer: (id: string) =>
    request(`/gacha/economy/shop/${encodeURIComponent(id)}/buy`, {
      method: "POST",
    }),
  // O catálogo item a item (40+ MB) é opt-in no backend e nenhuma tela usa.
  gachaEconomyOdds: () => request<GachaEconomyOdds>("/gacha/economy/odds"),
  gachaEconomyOwnedSkins: () =>
    request<GachaOwnedSkinCopy[]>("/gacha/economy/skins/mine"),
  gachaEconomyTradeUpCards: (copyIds: string[]) =>
    request<GachaTradeUpCardsResponse>("/gacha/economy/trade-up/cards", {
      method: "POST",
      body: JSON.stringify({ copyIds }),
    }),
  gachaEconomyTradeUpSkins: (copyIds: string[]) =>
    request<GachaTradeUpSkinsResponse>("/gacha/economy/trade-up/skins", {
      method: "POST",
      body: JSON.stringify({ copyIds }),
    }),
  crystalCheckout: (packageId: string, idempotencyKey: string) =>
    request<{
      id: string;
      status: "PENDING" | "PAID" | "REVERSED" | "EXPIRED";
      checkoutUrl: string | null;
    }>(
      "/billing/crystals/checkout",
      {
        method: "POST",
        body: JSON.stringify({ packageId, idempotencyKey }),
      },
    ),

  gachaBuyCosmetic: (body: { key: string }) =>
    request<{ purchased: string }>(`/gacha/cosmetics`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaSetCardBack: (key: string | null) =>
    request<{ gachaCardBack: string | null }>(`/gacha/card-back`, {
      method: "PATCH",
      body: JSON.stringify({ key }),
    }),

  gachaLoadout: () =>
    request<{ loadout: GachaLoadout; cardBack: string | null }>(
      `/gacha/loadout`,
    ),

  gachaSetLoadout: (slot: GachaLoadoutSlot, key: string | null) =>
    request<{ gachaLoadout: GachaLoadout }>(`/gacha/loadout`, {
      method: "PATCH",
      body: JSON.stringify({ slot, key }),
    }),

  gachaCardBackSvg: (key: string) =>
    request<{
      key: string;
      name: string;
      svg: string | null;
      previewUrl: string | null;
    }>(`/gacha/card-backs/${encodeURIComponent(key)}`),

  adminCardBacks: () =>
    request<
      Array<{
        id: string;
        key: string;
        name: string;
        description: string | null;
        type: string;
        svg: string | null;
        previewUrl: string | null;
        price: number;
        status: string;
      }>
    >("/gacha/admin/card-backs"),
  adminCreateCardBack: (body: {
    key: string;
    name: string;
    description?: string;
    type?: string;
    svg?: string;
    previewUrl?: string;
    price?: number;
    status?: string;
  }) =>
    request("/gacha/admin/card-backs", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateCardBack: (id: string, body: Record<string, unknown>) =>
    request(`/gacha/admin/card-backs/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminListSkins: (page = 1, limit = 48, search = "", active?: boolean) =>
    request<{
      data: AdminGachaSkin[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(
      `/gacha/admin/skins?page=${page}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ""}${active === undefined ? "" : `&active=${active}`}`,
    ),
  adminCreateSkin: (body: {
    name: string;
    imageUrl: string;
    cardId?: string | null;
    sourceUrl?: string | null;
    active?: boolean;
  }) =>
    request(`/gacha/admin/skins`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateSkin: (
    id: string,
    body: {
      name?: string;
      imageUrl?: string;
      sourceUrl?: string | null;
      cardId?: string | null;
      rarity?: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
      active?: boolean;
      blocked?: boolean;
    },
  ) =>
    request<AdminGachaSkin>(`/gacha/admin/skins/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminDeleteSkin: (id: string) =>
    request<void>(`/gacha/admin/skins/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  adminGachaConfig: () =>
    request<
      Array<{
        key: string;
        value: unknown;
        label: string;
        group: string;
      }>
    >("/gacha/admin/config"),
  adminUpdateGachaConfig: (key: string, value: unknown, reason?: string) =>
    request(`/gacha/admin/config/${encodeURIComponent(key)}`, {
      method: "PATCH",
      body: JSON.stringify({ value, ...(reason ? { reason } : {}) }),
    }),

  gachaListings: (
    page = 1,
    limit = 24,
    sort = "price",
    rarity = "",
    foil = "",
  ) =>
    request<GachaListingPage>(
      `/gacha/listings?page=${page}&limit=${limit}&sort=${sort}&rarity=${rarity}&foil=${foil}`,
    ),

  gachaMyListings: () => request<GachaListing[]>(`/gacha/listings/mine`),

  gachaListCreate: (body: { userCardId: string; price: number }) =>
    request<GachaListing>(`/gacha/listings`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaListCancel: (id: string) =>
    request<{ cancelled: true }>(
      `/gacha/listings/${encodeURIComponent(id)}/cancel`,
      { method: "POST" },
    ),

  gachaListBuy: (id: string) =>
    request<{ purchased: string; price: number }>(
      `/gacha/listings/${encodeURIComponent(id)}/buy`,
      { method: "POST" },
    ),

  gachaSpins: () => request<GachaSpinPreview[]>(`/gacha/spins`),

  gachaSpin: (signal?: AbortSignal) =>
    request<GachaSpinPreview>(`/gacha/spin`, { method: "POST", signal }),

  gachaSkins: (
    page = 1,
    limit = 48,
    search = "",
    includeOwned: "all" | "count" | "none" = "all",
    ownedPage?: number,
    ownedLimit = 48,
  ) => {
    const query = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      search,
    });
    if (includeOwned !== "all") query.set("includeOwned", includeOwned);
    if (ownedPage !== undefined) {
      query.set("ownedPage", String(ownedPage));
      query.set("ownedLimit", String(ownedLimit));
    }
    return request<GachaSkinsResponse>(`/gacha/skins?${query}`);
  },
  gachaRecentSkinSpins: () =>
    request<GachaSkinSpinActivity[]>(`/gacha/skins/recent`),
  gachaSkinSpin: () =>
    request<{
      skin: GachaSkin;
      nextSpinAt: string;
      price: number;
      crystalBalance: number;
    }>(`/gacha/skins/spin`, { method: "POST" }),
  gachaEquipSkin: (skinId: string | null) =>
    request<{ equippedSkinId: string | null }>(`/gacha/skins/equip`, {
      method: "PATCH",
      body: JSON.stringify({ skinId }),
    }),
  gachaCardSkins: (userCardId: string) =>
    request<{
      skins: Array<Pick<GachaSkin, "name" | "imageUrl"> & { skinId: string }>;
      selectedSkinId: string | null;
      baseImage: string | null;
    }>(`/gacha/user-cards/${encodeURIComponent(userCardId)}/skins`),
  gachaApplyCardSkin: (userCardId: string, skinId: string | null) =>
    request<GachaPull>(
      `/gacha/user-cards/${encodeURIComponent(userCardId)}/skin`,
      {
        method: "PATCH",
        body: JSON.stringify({ skinId }),
      },
    ),

  gachaClaim: (body: { spinId: string }) =>
    request<GachaPullResponse>(`/gacha/claim`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaClaimCompensation: () =>
    request<GachaPullResponse>(`/gacha/claim-compensation`, {
      method: "POST",
    }),

  gachaBypass: () =>
    request<
      GachaBypassCheckout | { alreadyUnlocked: true } | { unlocked: true }
    >(`/gacha/bypass`, {
      method: "POST",
    }),

  gachaBypassStatus: (reference: string) =>
    request<{ status: GachaBypassStatus }>(
      `/gacha/bypass/${encodeURIComponent(reference)}`,
    ),

  gachaCollection: (
    userId: string,
    page = 1,
    limit = 24,
    sort = "value",
    rarity = "",
    foil = "",
    search = "",
    eligibleKind = "",
  ) =>
    request<
      Omit<GachaCollectionResponse, "data"> & { data: GachaPullResponse[] }
    >(
      `/gacha/collection?userId=${encodeURIComponent(userId)}&page=${page}&limit=${limit}&sort=${sort}&rarity=${rarity}&foil=${foil}&search=${encodeURIComponent(search)}&eligibleKind=${encodeURIComponent(eligibleKind)}`,
    ),
  gachaOwnedCard: (userCardId: string) =>
    request<{ card: GachaPullResponse | null }>(
      `/gacha/collection/${encodeURIComponent(userCardId)}`,
    ),

  gachaFeatured: () => request<GachaFeatured | null>(`/gacha/featured`),
  gachaCollectionProgress: () =>
    request<GachaCollectionProgress[]>(`/gacha/collections/progress`),
  gachaEngagementPilot: () =>
    request<{ enabled: boolean; percent: number }>(`/gacha/engagement-pilot`),
  updateGachaCollectionPreferences: (body: {
    favoriteCollectionId: string | null;
    pinnedCollectionIds: string[];
  }) =>
    request<GachaCollectionProgress[]>(`/gacha/collections/preferences`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminGachaEngagementPilot: () =>
    request<GachaEngagementPilotDashboard>(`/gacha/admin/engagement-pilot`),
  adminUpdateGachaEngagementPilot: (percent: number) =>
    request<GachaEngagementPilotDashboard>(`/gacha/admin/engagement-pilot`, {
      method: "PATCH",
      body: JSON.stringify({ percent }),
    }),
  setGachaFeatured: (userCardId: string) =>
    request<GachaFeatured>(`/gacha/featured`, {
      method: "PATCH",
      body: JSON.stringify({ userCardId }),
    }),
  removeGachaFeatured: () =>
    request<{ featuredUserCardId: null }>(`/gacha/featured`, {
      method: "DELETE",
    }),
  gachaPublicCard: (id: string) =>
    request<GachaPull>(`/gacha/cards/${encodeURIComponent(id)}`),
  gachaPublicFeatured: (userId: string) =>
    request<GachaFeatured | null>(
      `/gacha/featured/${encodeURIComponent(userId)}`,
    ),
  gachaProfileShowcase: (userId: string) =>
    request<GachaProfileShowcase | null>(
      `/gacha/profile-showcase/${encodeURIComponent(userId)}`,
    ),
  gachaProfileFavoriteCardIds: () =>
    request<string[]>(`/gacha/profile/favorites`),
  updateGachaProfileFavoriteCardIds: (userCardIds: string[]) =>
    request<string[]>(`/gacha/profile/favorites`, {
      method: "PATCH",
      body: JSON.stringify({ userCardIds }),
    }),

  gachaEncyclopedia: (query: string, signal?: AbortSignal) =>
    request<GachaEncyclopedia>(`/gacha/encyclopedia?${query}`, { signal }),
  gachaEncyclopediaCardOwners: (cardId: string) =>
    request<GachaEncyclopediaOwner[]>(
      `/gacha/encyclopedia/${encodeURIComponent(cardId)}/owners`,
    ),
  gachaEncyclopediaSuggestions: (query: string, signal?: AbortSignal) =>
    request<string[]>(
      `/gacha/encyclopedia/suggestions?q=${encodeURIComponent(query)}`,
      { signal },
    ),
  gachaWishlist: (
    userId?: string,
    query: GachaWishlistQuery = {},
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams();
    if (userId) params.set("userId", userId);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params.set(key, String(value));
    }
    return request<GachaWishlistResponse>(`/gacha/wishlist?${params}`, {
      signal,
    });
  },
  gachaWishlistCard: (cardId: string, body: Record<string, unknown> = {}) =>
    request(`/gacha/wishlist/cards/${encodeURIComponent(cardId)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  gachaWishlistCardDelete: (cardId: string) =>
    request(`/gacha/wishlist/cards/${encodeURIComponent(cardId)}`, {
      method: "DELETE",
    }),
  gachaWishlistSet: (animeId: string, body: Record<string, unknown> = {}) =>
    request(`/gacha/wishlist/sets/${encodeURIComponent(animeId)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  gachaWishlistSetDelete: (animeId: string) =>
    request(`/gacha/wishlist/sets/${encodeURIComponent(animeId)}`, {
      method: "DELETE",
    }),
  gachaWishlistOrphanSet: (animeTitle: string) =>
    request(`/gacha/wishlist/orphan-sets`, {
      method: "PUT",
      body: JSON.stringify({ animeTitle }),
    }),
  gachaWishlistOrphanSetDelete: (animeTitle: string) =>
    request(`/gacha/wishlist/orphan-sets`, {
      method: "DELETE",
      body: JSON.stringify({ animeTitle }),
    }),
  gachaWishlistPrivacy: (isPublic: boolean) =>
    request<{ gachaWishlistPublic: boolean }>("/gacha/wishlist/privacy", {
      method: "PATCH",
      body: JSON.stringify({ isPublic }),
    }),
  gachaWishlistInterested: (
    cardId: string,
    params: {
      animeId?: string | null;
      condition: number;
      foil: string;
      edition: number;
    },
  ) =>
    request<GachaInterestedUser[]>(
      `/gacha/wishlist/interested/${encodeURIComponent(cardId)}?animeId=${encodeURIComponent(params.animeId ?? "")}&condition=${params.condition}&foil=${encodeURIComponent(params.foil)}&edition=${params.edition}`,
    ),

  gachaTradeCreate: (body: {
    offeredUserCardIds: string[];
    requestedUserCardIds: string[];
    crystalsOffered?: number;
    crystalsRequested?: number;
    itemsOffered?: GachaItemAmount[];
    itemsRequested?: GachaItemAmount[];
  }) =>
    request<GachaTrade>(`/gacha/trades`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaTradeCounter: (
    id: string,
    body: {
      offeredUserCardIds?: string[];
      requestedUserCardIds?: string[];
      crystalsOffered?: number;
      crystalsRequested?: number;
      itemsOffered?: GachaItemAmount[];
      itemsRequested?: GachaItemAmount[];
    },
  ) =>
    request<GachaTrade>(`/gacha/trades/${encodeURIComponent(id)}/counter`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  gachaMyTrades: () => request<GachaTrade[]>(`/gacha/trades/mine`),

  gachaTradeAccept: (id: string) =>
    request<GachaTrade>(`/gacha/trades/${encodeURIComponent(id)}/accept`, {
      method: "POST",
    }),

  gachaTradeCancel: (id: string) =>
    request<{ id: string; status: string }>(
      `/gacha/trades/${encodeURIComponent(id)}/cancel`,
      { method: "POST" },
    ),

  gachaTradeDecline: (id: string) =>
    request<{ id: string; status: string }>(
      `/gacha/trades/${encodeURIComponent(id)}/decline`,
      { method: "POST" },
    ),

  gachaRecent: (limit = 20) =>
    request<GachaPullResponse[]>(`/gacha/recent?limit=${limit}`),

  gachaRanking: (limit = 20) =>
    request<GachaRankingEntry[]>(`/gacha/ranking?limit=${limit}`),

  // --- Admin: central de notificações ---
  adminSearchNotificationRecipients: (
    search?: string,
    page = 1,
    limit = 20,
  ) => {
    const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) qs.set("search", search);
    return request<Paginated<AdminNotificationRecipient>>(
      `/admin/notification/recipients?${qs.toString()}`,
    );
  },

  adminGetNotificationAudience: () =>
    request<{ count: number }>(`/admin/notification/audience`),

  adminSendNotification: (body: SendAdminNotificationInput) =>
    request<AdminNotificationSendResult>(`/admin/notification/send`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  adminListNotificationHistory: (
    page = 1,
    limit = 20,
    filters?: { category?: AdminNotificationCategory; search?: string },
  ) => {
    const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (filters?.category) qs.set("category", filters.category);
    if (filters?.search) qs.set("search", filters.search);
    return request<AdminNotificationHistoryResponse>(
      `/admin/notification/history?${qs.toString()}`,
    );
  },

  adminGetNotificationCampaign: (id: string, page = 1, limit = 20) =>
    request<AdminNotificationDetail>(
      `/admin/notification/${encodeURIComponent(id)}?page=${page}&limit=${limit}`,
    ),

  revalidateAdminCache,
};

export type RoomStatus = "SCHEDULED" | "LIVE" | "ENDED";

export type RoomQueueItemStatus = "PENDING" | "PLAYING" | "WATCHED" | "SKIPPED";

export interface RoomQueueItem {
  id: string;
  roomId: string;
  animeSlug: string;
  episodeNumber: number;
  position: number;
  status: RoomQueueItemStatus;
  addedById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoomInviteResponse {
  token: string;
  inviteUrl: string;
  expiresAt: string;
  version: number;
}

export interface SeasonalEventResponse {
  eventKey: string;
  season: string;
  title: string;
  theme: string;
  featuredLists: Array<{ slug: string; title: string; description: string | null; owner: { userName: string }; _count: { items: number } }>;
  categories: Array<{ key: string; label: string; votes: Array<{ key: string; label: string; count: number }>; myVote: string | null }>;
  availableCosmetics: Array<{ key: string; name: string; type: string; previewUrl: string | null }>;
  unlockedCosmetics: string[];
  campaign: { enabled: boolean; title: string; description: string; ctaLabel: string; href: string; animeSlug: string };
}

export interface AnimeClubSummary {
  id: string;
  slug: string;
  animeSlug: string;
  nextEpisodeNumber: number;
  nextMeetingAt: string;
  list: { slug: string; title: string; description: string | null; _count: { items: number } };
  sessions: Array<{ episodeNumber: number; scheduledAt: string; room: { slug: string; status: string } }>;
}

export interface ClubDiscussionMessage {
  id: string;
  episodeNumber: number;
  content: string;
  createdAt: string;
  user: { id: string; name: string; userName: string; avatar: string | null };
}

export interface RoomSummary {
  id: string;
  slug: string;
  creatorId?: string;
  hostId?: string;
  animeSlug: string;
  episodeNumber: number;
  roomEpisodeNumber?: number;
  progressSec?: number;
  lastVisitedAt?: string;
  status: RoomStatus | string;
  isPublic?: boolean;
  controlLocked?: boolean;
  scheduledAt?: string | null;
  endedAt?: string | null;
  maxParticipants: number;
  participants: number;
  queueCount?: number;
  isHost?: boolean;
}

export interface RoomLobbyResponse {
  rooms: RoomSummary[];
  recent: RoomSummary[];
}

export interface RoomInfo {
  id: string;
  slug: string;
  creatorId?: string;
  hostId?: string;
  animeSlug: string;
  episodeNumber: number;
  isPublic?: boolean;
  status?: RoomStatus;
  scheduledAt?: string | null;
  endedAt?: string | null;
  controlLocked?: boolean;
  inviteToken?: string | null;
  inviteUrl?: string | null;
  inviteExpiresAt?: string | null;
  inviteRevokedAt?: string | null;
  queue?: number[];
  queueItems?: RoomQueueItem[];
  isHost?: boolean;
  resume?: {
    episodeNumber: number;
    progressSec: number;
    updatedAt: string;
  } | null;
  maxParticipants: number;
  expiresAt: string;
  createdAt: string;
}

export interface RoomMessageItem {
  id: string;
  roomId: string;
  userId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    userName: string | null;
    avatar: string | null;
    isVip?: boolean;
    vipTier?: string | null;
    vipMonths?: number;
    vipNameStyle?: string | null;
    vipAvatarFrame?: string | null;
    isGuest?: boolean;
  };
}

export interface AdminUserListItem {
  id: string;
  email: string;
  name: string | null;
  userName: string | null;
  role: "USER" | "ADMIN" | "SUPERADMIN";
  isVerified: boolean;
  suspendedUntil: string | null;
  suspendedReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserDetail extends AdminUserListItem {
  avatar: string | null;
  bio: string | null;
  _count: {
    comments: number;
    ratings: number;
    favorites: number;
    watchHistories: number;
    reportsFiled: number;
  };
}

export interface AdminDashboardStats {
  totals: {
    users: number;
    animes: number;
    episodes: number;
    comments: number;
    posts: number;
    ratings: number;
    favorites: number;
    watchHistories: number;
  };
  moderation: {
    pendingReports: number;
    suspendedUsers: number;
    pendingFeedbacks: number;
    pendingAnimeRequests: number;
  };
  weekly: {
    newUsers: number;
    newPosts: number;
    newComments: number;
  };
  admins: number;
}

export interface AdminPostItem {
  id: string;
  content: string;
  status: "VISIBLE" | "HIDDEN_BY_MOD";
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    userName: string | null;
    avatar: string | null;
  };
  anime: {
    id: string;
    slug: string;
    title: string;
  } | null;
  _count: {
    likes: number;
    comments: number;
  };
}

export interface SiteSettings {
  siteName: string;
  siteDescription: string;
  registrationOpen: boolean;
  maintenanceMode: boolean;
  exoclickPrerollEnabled: boolean;
  exoclickPrerollMobileEnabled: boolean;
  exoclickPrerollVastUrl: string;
  exoclickPrerollSkipAfterSec: number;
  exoclickPrerollTimeoutMs: number;
  exoclickPrerollCooldownMin: number;
  exoclickPopunderDesktopEnabled: boolean;
  monetagEnabled: boolean;
}

export type PublicSettings = SiteSettings;
export type UpdateSiteSettings = Partial<SiteSettings>;

export interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  status: string;
  admin: {
    email: string;
    role: string;
  };
  ipAddress: string;
  createdAt: string;
}

export interface WatchtowerJobStats {
  PENDING?: number;
  RUNNING?: number;
  DONE?: number;
  FAILED?: number;
  DEAD?: number;
}

export interface WatchtowerSourceHealth {
  sourceId: string;
  disabled: boolean;
  consecutiveFailures: number;
  lastCheckedAt: string | null;
  lastError: string | null;
  lastFailureKind?: string | null;
  availabilityFailures?: number;
  contentMisses?: number;
  extractionFailures?: number;
  validationFailures?: number;
  capacityFailures?: number;
}

export interface WatchtowerStatus {
  jobs: WatchtowerJobStats;
  retryableJobs?: { id: string; type: string; status: "DEAD" | "FAILED" }[];
  sources: WatchtowerSourceHealth[];
  paused?: boolean;
}

export interface WatchtowerReconciliationCandidate {
  id?: string;
  slug?: string;
  title?: string;
  anilistId?: number | null;
}

export interface WatchtowerReconciliationItem {
  id: string;
  animeId: string;
  provider: string;
  scopeKey: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason?: string | null;
  candidates: WatchtowerReconciliationCandidate[];
  incomingSnapshot?: {
    sourceId?: string;
    sourceSlug?: string;
    sourceUrl?: string;
    season?: number;
    expectedTitle?: string;
    audio?: string;
  } | null;
  anime?: {
    id: string;
    slug: string;
    title: string;
    year?: number | null;
    format?: string | null;
    anilistId?: number | null;
    malId?: number | null;
  };
}

export interface WatchtowerReconciliationListResponse {
  data: WatchtowerReconciliationItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export type AdminAnimeIssueFilter =
  | "broken_episodes"
  | "no_episodes"
  | "catalog_unpublished"
  | "no_anilist";

export interface AdminAnimeSourceMapping {
  id: string;
  sourceId: string;
  externalUrl: string;
  audio: string;
  confidence: number;
  verifiedAt?: string | null;
  lastError?: string | null;
  updatedAt: string;
}

export interface AdminAnimeRecentJob {
  id: string;
  type: string;
  dedupeKey: string;
  status: string;
  priority: number;
  attempts: number;
  maxAttempts: number;
  lastError?: string | null;
  updatedAt: string;
}

export interface AdminAnimeEpisodeRow {
  season: number;
  number: number;
  title?: string | null;
  videoBroken: boolean;
  hasVideo: boolean;
}

export type AdminAnimeDetail = Omit<Anime, "episodes"> & {
  catalogUnpublished?: boolean;
  _count: { episodes: number };
  episodes: AdminAnimeEpisodeRow[];
  sourceMappings?: AdminAnimeSourceMapping[];
  recentJobs?: AdminAnimeRecentJob[];
};

export interface ImportSummaryItem {
  animeId: string;
  slug: string;
  title: string;
  externalId: string | null;
}

export interface ImportNotFoundItem {
  title: string;
  externalId: string | null;
}

export interface InvalidImportEntry {
  reason: string;
  rawTitle?: string;
  externalId?: string | null;
}

export interface ImportResult {
  source: "mal" | "anilist";
  destination: "favorites" | "community-list";
  listSlug?: string;
  total: number;
  imported: number;
  alreadyExisting: number;
  notFound: number;
  invalid: number;
  truncated?: boolean;
  items: {
    imported: ImportSummaryItem[];
    alreadyExisting: ImportSummaryItem[];
    notFound: ImportNotFoundItem[];
    invalid: InvalidImportEntry[];
  };
}
