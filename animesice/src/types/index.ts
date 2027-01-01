// Animesice - Tipos alinhados com o Prisma (backend animesice-back/schema.prisma)

export type AnimeFormat = "TV" | "MOVIE" | "OVA" | "ONA" | "SPECIAL" | "MUSIC";
export type AnimeSeason = "WINTER" | "SPRING" | "SUMMER" | "FALL";
export type SortMode = "recentlyAdded" | "rating" | "views" | "year" | "title";
export type AnimeAliasLocale = "en" | "pt-BR" | "ja-Latn" | "ja";
export type EditableAnimeAliasLocale = "en" | "pt-BR";

export interface AnimeAlias {
  id?: string;
  locale: AnimeAliasLocale;
  title: string;
  kind?: "MAIN" | "ALIAS";
  source?: "ANILIST" | "MAL" | "TMDB" | "MANUAL";
  isPrimary?: boolean;
}

export interface AnimeSchedule {
  id: string;
  animeId: string;
  dayOfWeek: number;
  time: string | null;
}

export interface Genre {
  id: string;
  slug: string;
  name: string;
  _count?: { animes: number };
}

export interface EpisodeSourceInfo {
  id: string;
  sourceId: string;
  pageUrl: string;
  audio: "LEGENDADO" | "DUBLADO";
  verifiedAt: string | null;
  lastError: string | null;
}

export interface Episode {
  id: string;
  number: number;
  season: number;
  title: string | null;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  embedUrl: string | null;
  duration: string | null;
  views: number;
  videoBroken?: boolean;
  videoCheckedAt?: string | null;
  sources?: EpisodeSourceInfo[];
  dateModified: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AudioCounterpart {
  slug: string;
  title: string;
  audio: "LEGENDADO" | "DUBLADO";
}

export interface Anime {
  id: string;
  slug: string;
  title: string;
  synopsis: string | null;
  coverImage: string | null;
  bannerImage: string | null;
  rating: number | null;
  ageRating: string | null;
  status: string;
  audio: "LEGENDADO" | "DUBLADO";
  format?: AnimeFormat | null;
  year?: number | null;
  season?: AnimeSeason | null;
  studios?: string[];
  themes?: string[];
  alternativeTitles?: string[];
  aliases?: AnimeAlias[];
  japaneseTitle?: string | null;
  source?: string | null;
  releaseDate?: string | null;
  endDate?: string | null;
  episodeCount?: number | null;
  anilistId?: number | null;
  malId?: number | null;
  published?: boolean;
  editorialSynopsis?: string | null;
  editorialWhereToWatch?: string | null;
  editorialDubbingInfo?: string | null;
  editorialSeasonsInfo?: string | null;
  audioCounterpart?: AudioCounterpart | null;
  genres?: Genre[];
  episodes?: Episode[];
  animeSchedules?: AnimeSchedule[];
  createdAt: string;
  updatedAt: string;
}

export interface Paginated<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export type { BlogPost, BlogPostInput } from "@/features/blog/types";

export interface Rating {
  userId: string;
  animeId: string;
  score: number;
  createdAt: string;
  updatedAt: string;
}

export interface RatingStats {
  average: number | null;
  count: number;
  min: number | null;
  max: number | null;
}

/** Avaliação de um usuário em perfil público (com o anime pai).
 *  Rating usa chave composta (userId + animeId) — não tem id nem review. */
export interface UserRating {
  score: number;
  createdAt: string;
  updatedAt: string;
  anime: {
    id: string;
    slug: string;
    title: string;
    coverImage: string | null;
  };
}

export interface AnimeStats {
  favorites: number;
  ratingAverage: number | null;
  ratingCount: number;
  ratingMin: number | null;
  ratingMax: number | null;
}

export interface ToggleFavoriteResponse {
  favorited: boolean;
  message: string;
}

export interface CheckFavoriteResponse {
  favorited: boolean;
}

export interface ToggleLikeResponse {
  liked: boolean;
}

export interface ContinueWatchingItem {
  episodeId: string;
  progress: number;
  duration: number | null;
  watchedAt: string;
  completed: boolean;
  episode: {
    id: string;
    number: number;
    title: string | null;
    thumbnailUrl: string | null;
    duration: string | null;
  };
  anime: Anime;
}

export interface AnimeWatchHistoryEntry {
  episodeNumber: number;
  progress: number;
  duration: number | null;
  completed: boolean;
}

export interface WatchHistoryItem {
  episodeId: string;
  progress: number;
  completed: boolean;
  watchedAt: string;
  episode: {
    id: string;
    number: number;
    title: string | null;
  };
  anime: {
    id: string;
    slug: string;
    title: string;
    coverImage: string | null;
  };
}

export interface NotificationItem {
  deepLink?: string | null;
  targetUrl?: string | null;
  groupKey?: string;
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  actorId?: string | null;
  targetId?: string | null;
  read: boolean;
  createdAt: string;
  /** Presente quando a notificação veio de um comunicado administrativo. */
  adminCategory?: AdminNotificationCategory | null;
}

export interface NotificationGroupSummary {
  type: string;
  groupKey: string;
  count: number;
  unreadCount: number;
  items: NotificationItem[];
}

export interface NotificationListResponse {
  data: NotificationItem[];
  groups?: NotificationGroupSummary[];
  unreadCount: number;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

/** Finalidade de um comunicado enviado pela administração. */
export type AdminNotificationCategory =
  | "THANKS"
  | "ANNOUNCEMENT"
  | "UPDATE"
  | "EVENT"
  | "COMPENSATION"
  | "GENERAL"
  | "CUSTOM";

export type AdminNotificationAudience = "SINGLE" | "SELECTED" | "GLOBAL";

export interface AdminNotificationRecipient {
  id: string;
  userName: string | null;
  name: string | null;
  avatar: string | null;
  role: "USER" | "ADMIN" | "SUPERADMIN";
}

export interface AdminNotificationCampaign {
  id: string;
  adminId: string;
  admin: {
    id: string;
    name: string | null;
    userName: string | null;
  };
  category: AdminNotificationCategory;
  audience: AdminNotificationAudience;
  title: string;
  body: string;
  linkUrl: string | null;
  recipientCount: number;
  createdAt: string;
}

export interface AdminNotificationHistoryResponse {
  data: AdminNotificationCampaign[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface AdminNotificationDetail extends AdminNotificationCampaign {
  recipients: {
    data: Array<{
      id: string;
      read: boolean;
      createdAt: string;
      user: AdminNotificationRecipient;
    }>;
    meta: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}

export interface SendAdminNotificationInput {
  audience: AdminNotificationAudience;
  userIds?: string[];
  category: AdminNotificationCategory;
  title: string;
  body: string;
  linkUrl?: string;
  dedupeKey: string;
  confirmGlobal?: boolean;
}

export interface AdminNotificationSendResult extends AdminNotificationCampaign {
  duplicate: boolean;
}

export interface PublicVipFields {
  isVip?: boolean;
  vipTier?: string | null;
  vipMonths?: number;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

export interface CommentItem {
  id: string;
  content: string;
  userId: string;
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
  };
  animeId: string | null;
  episodeId: string | null;
  parentId: string | null;
  edited: boolean;
  createdAt: string;
  updatedAt: string;
  replies?: CommentItem[];
  anime?: { slug: string; title: string } | null;
  _count?: {
    likes: number;
    replies: number;
  };
}

export interface CommentRepliesResponse {
  data: CommentItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface PublicUserProfile {
  discordUserId?: string | null;
  discordUsername?: string | null;
  showDiscord?: boolean;
  isSupporterVip?: boolean;
  isVip?: boolean;
  vipTier?: string | null;
  vipMonths?: number;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
  profileBackground?: {
    key: string;
    name: string;
    imageUrl: string;
    vipOnly?: boolean;
  } | null;
  id: string;
  name: string | null;
  userName: string | null;
  avatar: string | null;
  equippedGachaSkin?: { imageUrl: string } | null;
  profileCover: string | null;
  bio: string | null;
  myAnimeList: string | null;
  createdAt: string;
  _count: {
    comments: number;
    ratings: number;
    favorites: number;
    watchHistories: number;
    /** Contadores de follow — sempre presentes em /users/:id. */
    followers: number;
    following: number;
  };
}

/** Item de favorito público (registro do favorito + anime pai). */
export interface PublicFavoriteItem {
  createdAt: string;
  anime: {
    id: string;
    slug: string;
    title: string;
    coverImage: string | null;
    year: number | null;
    format: AnimeFormat | null;
  };
}

/** Item da biblioteca (anime list) pública de um usuário. */
export interface PublicAnimeListItem {
  userId: string;
  animeId: string;
  status: WatchStatus;
  episodesWatched: number;
  score: number | null;
  rewatchCount: number;
  private: boolean;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  anime: {
    id: string;
    slug: string;
    title: string;
    coverImage: string | null;
    year: number | null;
    format: AnimeFormat | null;
    genres?: Genre[];
    /** Total de episódios do anime — progresso real do usuário (ep. assistidos / total). */
    episodeCount?: number | null;
  };
}

/** Anime pai compacto dentro de um evento de atividade. */
export interface ActivityAnime {
  slug: string;
  title: string;
  coverImage: string | null;
}

/**
 * Evento do feed público de atividade de um usuário (GET /users/:id/activity).
 * União discriminada por `type` — cada forma carrega só os dados do evento.
 */
export type PublicActivityEvent =
  | {
      type: "watch";
      episodeNumber: number;
      anime: ActivityAnime;
      createdAt: string;
    }
  | {
      type: "rating";
      score: number;
      anime: ActivityAnime;
      createdAt: string;
    }
  | {
      type: "favorite";
      anime: ActivityAnime;
      createdAt: string;
    }
  | {
      type: "comment";
      id: string;
      content: string;
      edited: boolean;
      likeCount: number;
      anime: { slug: string; title: string } | null;
      createdAt: string;
    };

/** Episódio populado com o anime pai — usar em listas de "últimos episódios". */
export interface EpisodeWithAnime extends Episode {
  anime: Anime;
}

/** Resposta do calendário semanal. */
export interface CalendarResponse {
  byDay: Array<{
    day: number;
    label: string;
    animes: Anime[];
  }>;
  unscheduled: Anime[];
}

/** Resposta de animes por gênero. */
export interface GenreAnimesResponse {
  genre: { id: string; name: string; slug: string };
  data: Anime[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

/** Filtros de busca avançada. */
export interface AnimeFilters {
  page?: number;
  limit?: number;
  search?: string;
  genres?: string;
  status?: string;
  audio?: string;
  format?: string;
  year?: number;
  season?: string;
  ageRating?: string;
  minScore?: number;
  maxScore?: number;
  sort?: SortMode;
}

/** Watchlist item (UserAnimeList). */
export type WatchStatus =
  "PLANNING" | "WATCHING" | "COMPLETED" | "ON_HOLD" | "DROPPED";

export interface UserAnimeListItem {
  userId: string;
  animeId: string;
  status: WatchStatus;
  episodesWatched: number;
  score: number | null;
  notes: string | null;
  rewatchCount: number;
  private: boolean;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  anime: Anime;
}

export interface CheckListResponse {
  inList: boolean;
  status?: WatchStatus;
}

/** Notification preferences. */
export type NotificationType =
  | "MENTION" | "REQUEST_FULFILLED" | "LIST_INVITE"
  | "NEW_EPISODE"
  | "COMMENT_REPLY"
  | "COMMENT_LIKE"
  | "MODERATION_ACTION"
  | "SYSTEM"
  | "POST_LIKE"
  | "POST_COMMENT"
  | "NEW_FOLLOW";
export type NotificationChannel = "IN_APP" | "EMAIL";

export interface NotificationPreference {
  id: string;
  userId: string;
  typeId: NotificationType;
  channel: NotificationChannel;
  enabled: boolean;
}

/** Privacidade do perfil público (backend /settings/privacy). */
export interface PrivacySettings {
  profilePublic: boolean;
  showActivity: boolean;
  showFavorites: boolean;
  showRatings: boolean;
  showGacha: boolean;
  privateAnimeLists: number;
}

/** Moderation report. */
export type ReportTargetType =
  | "COMMENT"
  | "CHAT_MESSAGE"
  | "ROOM_MESSAGE"
  | "USER"
  | "ANIME"
  | "EPISODE"
  | "POST"
  | "POST_COMMENT";
export type ReportReason =
  | "SPAM"
  | "HARASSMENT"
  | "NSFW"
  | "SPOILER"
  | "ILLEGAL"
  | "VIDEO_NOT_LOADING"
  | "WRONG_AUDIO_SUBTITLE"
  | "WRONG_EPISODE"
  | "OTHER";
export type ReportStatusType = "PENDING" | "RESOLVED" | "DISMISSED";
export type ModerationActionType = "WARN" | "MUTE" | "BAN" | "DELETE_CONTENT";

export interface ReportItem {
  id: string;
  reporterId: string;
  reporter: { id: string; name: string | null; userName: string | null };
  moderatorId: string | null;
  moderator: {
    id: string;
    name: string | null;
    userName: string | null;
  } | null;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  notes: string | null;
  status: ReportStatusType;
  moderationNote: string | null;
  episode?: {
    id: string;
    number: number;
    anime: { title: string; slug: string };
  } | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReportListResponse {
  data: ReportItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ModerationActionItem {
  id: string;
  userId: string;
  user: { id: string; name: string | null; userName: string | null };
  moderatorId: string;
  moderator: { id: string; name: string | null; userName: string | null };
  actionType: ModerationActionType;
  reason: string | null;
  expiresAt: string | null;
  createdAt: string;
}

/** Autor compacto (post do feed / comentário de post). */
export interface SocialUser {
  id: string;
  name: string | null;
  userName: string | null;
  avatar: string | null;
  gachaCosmetics?: string[];
  gachaCardBack?: string | null;
  gachaLoadout?: GachaLoadout | null;
  isVip?: boolean;
  vipTier?: string | null;
  vipMonths?: number;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

/** Anime referenciado em um post do feed. */
export interface PostAnime {
  id: string;
  slug: string;
  title: string;
  coverImage: string | null;
  malId?: number | null;
}

/** Post do feed social (GET /social/posts). */
export interface SocialPost {
  id: string;
  content: string;
  kind: string;
  meta: GachaPullMeta | null;
  animeId: string | null;
  anime: PostAnime | null;
  user: SocialUser;
  _count: { likes: number; comments: number };
  hasLiked: boolean;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Comentário em um post do feed. */
export interface PostCommentItem {
  id: string;
  postId: string;
  content: string;
  user: SocialUser;
  createdAt: string;
}

/** Meta de um post GACHA_PULL (pull Épico+ publicado no feed). */
export interface GachaPullMeta {
  userCardId: string;
  cardId: string;
  name: string;
  image: string | null;
  imageHidden?: boolean;
  rarity: string;
  foil: string;
  condition: number;
  edition: number;
  value: number;
}

/** Carta do gacha (personagem cacheado do AniList). */
export interface AdminGachaCard {
  id: string;
  name: string;
  image: string | null;
  imageHidden: boolean;
  rarity: string;
  favourites: number;
  animeId: string | null;
  animeTitle: string | null;
  createdAt: string;
  updatedAt: string;
  status: "DRAFT" | "REVIEW" | "ACTIVE" | "ARCHIVED";
  source: "MAL" | "MANUAL";
  variantName: string | null;
  variantType: string;
  anime?: PostAnime | null;
  _count?: { owners: number };
}

export interface AdminGachaCardSet {
  id: string;
  title: string;
  slug: string;
  coverImage: string | null;
  year?: number | null;
  malId?: number | null;
  totalCards: number;
  activeCards: number;
  draftCards: number;
  archivedCards: number;
  totalOwners: number;
  rarityCounts: Record<string, number>;
}

export interface AdminGachaSkin {
  id: string;
  cardId: string | null;
  name: string;
  imageUrl: string;
  sourceUrl: string | null;
  active: boolean;
  blocked: boolean;
  rarity: string;
  createdAt: string;
  updatedAt: string;
  _count?: { owners: number; buyOrders: number };
  card?: Pick<AdminGachaCard, "id" | "name" | "image"> | null;
}

export interface GachaCardInfo {
  id: string;
  name: string;
  image: string | null;
  imageHidden: boolean;
  rarity: string;
  favourites: number;
  animeId: string | null;
  animeTitle: string | null;
  anime: PostAnime | null;
}

/** Cópia de carta de um usuário. */
export interface GachaPull {
  id: string;
  condition: number;
  conditionLabel?: string;
  foil: string;
  edition: number;
  value: number;
  rankedValue?: number;
  valueOverride?: number | null;
  /** Fragmento bônus do giro (5%): só na prévia anunciada; o claim credita o fragmento no inventário e a carta resgatada não carrega selo. */
  bonusShard?: GachaBonusDropKind | null;
  rouletteSpinGranted?: boolean;
  ampulhetaDropped?: boolean;
  obtainedAt: string;
  user: SocialUser;
  card: GachaCardInfo;
  originalUser?: SocialUser | null;
  skin?: Pick<GachaSkin, "id" | "name" | "imageUrl"> | null;
}

/** Status do roll diário + giros/claim (campos novos opcionais p/ compat). */
export interface GachaStatus {
  canRoll: boolean;
  rollsLeft: number;
  nextRollAt: string | null;
  pityDaysLeft: number;
  pityDue: boolean;
  spinsLeft?: number;
  canSpin?: boolean;
  nextSpinAt?: string | null;
  canClaim?: boolean;
  nextClaimAt?: string | null;
  claimWarning?: string | null;
  bypassPriceCents?: number | null;
  ampulhetaCount?: number;
  rouletteSpins?: number;
  rouletteEnabled?: boolean;
  claimEvent?: { name: string; tiers: string[] } | null;
  pointsBalance?: number;
  pointsCosmetics?: string[];
  crystalBalance?: number;
  crystalReserved?: number;
}

export interface GachaSkin {
  id: string;
  characterId: string;
  name: string;
  imageUrl: string;
  owned: boolean;
  equipped: boolean;
  sourceUrl?: string | null;
  acquiredAt?: string | null;
}

export interface GachaSkinsResponse {
  skins: GachaSkin[];
  owned: GachaSkin[];
  equippedSkin?: GachaSkin | null;
  ownedMeta?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  equippedSkinId: string | null;
  crystalBalance: number;
  crystalReserved: number;
  canSpin: boolean;
  nextSpinAt: string | null;
  spinPrice: number;
  cooldownHours: number;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface GachaSkinSpinActivity {
  id: string;
  createdAt: string;
  skin: Pick<GachaSkin, "id" | "name" | "imageUrl">;
  user: Pick<SocialUser, "name" | "userName" | "avatar">;
}

/** Slots equipáveis de loadout. A capa tem coluna própria no backend. */
export type GachaLoadoutSlot = "FRAME" | "HIGHLIGHT";

export interface GachaLoadout {
  FRAME: string | null;
  HIGHLIGHT: string | null;
}

export interface GachaShopItem {
  key: string;
  type?: "BACK" | "FRAME" | "HIGHLIGHT";
  label: string;
  description: string;
  price: number;
  owned: boolean;
  seasonalExclusive?: boolean;
  svg?: string;
  previewUrl?: string;
}

export interface GachaShop {
  balance: number;
  cosmetics: GachaShopItem[];
  activeCardBack?: string | null;
}

/** Anúncio do mercado — buy-now por Crystais, expira em 48h. */
export interface GachaListing {
  id: string;
  userId: string;
  price: number;
  status: "ACTIVE" | "SOLD" | "CANCELLED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  user: SocialUser;
  userCard: GachaPull;
  interestedCount?: number;
}

export interface GachaListingPage {
  data: GachaListing[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface GachaInterestedUser {
  id: string;
  name: string | null;
  userName: string | null;
  avatar: string | null;
}

export type GachaPointEventType = "MINT" | "SPEND" | "SALE" | "TAX" | "ADMIN";

export interface GachaPointEvent {
  id: string;
  delta: number;
  type: GachaPointEventType;
  refId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface GachaPointsPage {
  balance: number;
  events: GachaPointEvent[];
  meta: { page: number; limit: number; total: number };
}

export type CrystalEventType =
  | "INITIAL"
  | "MINT"
  | "DAILY"
  | "SPEND"
  | "PURCHASE"
  | "SALE"
  | "TAX"
  | "ADMIN"
  | "BURN"
  | "CHARGEBACK"
  | "FEATURED"
  | "COLLECTION";

export interface CrystalEvent {
  id: string;
  delta: number;
  type: CrystalEventType;
  refId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface CrystalPage {
  balance: number;
  reserved: number;
  available: number;
  dailyClaimedToday: boolean;
  events: CrystalEvent[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export type GachaBoxTier = "COMMON" | "RARE" | "PREMIUM";
export type GachaFoil = "HOLO" | "GOLD" | "INK" | "PRISM";

export type GachaItemKind =
  | "TITANITA"
  | "TITANITA_SOMBRIA"
  | "DRACONICA"
  | "SOMBRIA_DRACONICA"
  | "PROTECAO"
  | "EXTRATOR_FOIL";

export type GachaConsumableItemKind = "PROTECAO" | "EXTRATOR_FOIL";
export type GachaStoneItemKind = Exclude<GachaItemKind, GachaConsumableItemKind>;
export type GachaBonusDropKind = GachaItemKind | "ROULETTE_SPIN";

export type GachaEssenceKind =
  `ESSENCIA_${"COMUM" | "INCOMUM" | "RARA" | "EPICA" | "LENDARIA" | "MITICA" | "GALACTICA"}`;
export interface GachaCatalogItem {
  id: string;
  name: string;
  field: string;
}
export interface GachaItemAmount {
  itemId: string;
  quantity: number;
}
export interface GachaRewardCode {
  id: string;
  code: string;
  crystals: number;
  items: GachaItemAmount[];
  maxUses: number | null;
  uses: number;
  active: boolean;
  expiresAt: string | null;
  _count?: { redemptions: number };
}
export interface GachaRewardCodeInput {
  code?: string;
  crystals?: number;
  items?: GachaItemAmount[];
  maxUses?: number;
  expiresAt?: string;
}
export interface GachaItemConfig {
  essence_shop_price?: Record<GachaEssenceKind, number>;
  essence_shop_enabled?: Record<GachaEssenceKind, boolean>;
  essence_kind_weights?: Record<GachaBoxTier, Record<GachaEssenceKind, number>>;
  item_shop_price: Record<GachaItemKind, number>;
  item_shop_enabled?: Record<GachaItemKind, boolean>;
  item_drop_available?: Record<GachaItemKind, boolean>;
  item_convert_value: Record<GachaItemKind, number>;
  item_recipes: Partial<Record<GachaStoneItemKind, number>>;
  item_eligibility: Partial<
    Record<
      GachaStoneItemKind,
      {
        foils: string[];
        sourceConditions: string[];
        maxCondition: string;
      }
    >
  >;
  item_condition_anchor: Partial<
    Record<"PLAYED" | "EX" | "NM" | "MINT", number>
  >;
  foil_extract_fragments?: Record<string, number>;
  gem_fragment_recipe?: number;
  card_floors: Record<string, number>;
  base_value: Record<string, number>;
  foil_mult: Record<string, number>;
  reroll_cost_pct: number;
  reroll_protection_mint_block: boolean;
}

export interface GachaEconomyInventory {
  itemCatalog?: GachaCatalogItem[];
  essenciaComum?: number;
  essenciaIncomum?: number;
  essenciaRara?: number;
  essenciaEpica?: number;
  essenciaLendaria?: number;
  essenciaMitica?: number;
  essenciaGalactica?: number;
  commonBoxes: number;
  rareBoxes: number;
  premiumBoxes: number;
  keys: number;
  spinResets: number;
  rouletteSpins?: number;
  ampulhetaEter: number;
  weeklyRewardReady: boolean;
  loyaltyDays: number;
  loyaltyRarePlusReady: boolean;
  balance: number;
  reserved: number;
  available: number;
  titanitaShards: number;
  titanitaItems: number;
  titanitaSombriaShards: number;
  titanitaSombriaItems: number;
  draconicaShards: number;
  draconicaItems: number;
  sombriaDraconicaShards: number;
  sombriaDraconicaItems: number;
  holoShards: number;
  goldShards: number;
  inkShards: number;
  prismShards: number;
  holoGems: number;
  goldGems: number;
  inkGems: number;
  prismGems: number;
  protecao: number;
  foilExtractors?: number;
  itemConfig: GachaItemConfig;
  dailyClaimedToday: boolean;
  watchEarnedToday: number;
}

export type GachaRoulettePrizeCategory =
  | "CRYSTAL"
  | "KEY"
  | "SPIN_RESET"
  | "COMMON_BOX"
  | "RARE_BOX"
  | "PREMIUM_BOX"
  | "KEY_RARE_BOX"
  | "KEY_PREMIUM_BOX"
  | "ITEM"
  | "FOIL_SHARD"
  | "FOIL_GEM"
  | "ESSENCE"
  | "CARD"
  | "SKIN"
  | "CARD_BACK";

export interface GachaRouletteWheelPrize {
  id: string;
  label: string;
  category: GachaRoulettePrizeCategory;
  itemId: string | null;
  quantity: number;
}

export interface GachaRouletteSpinRecord {
  id: string;
  operationId: string;
  prizeId: string;
  prizeLabel: string;
  category: GachaRoulettePrizeCategory;
  itemId: string | null;
  quantity: number;
  reward: Record<string, unknown>;
  createdAt: string;
  user?: {
    id: string;
    name: string | null;
    userName: string | null;
    email?: string;
    avatar: string | null;
  };
}

export interface GachaRewardsHubResponse {
  enabled: boolean;
  spinsAvailable: number;
  pendingCount: number;
  wheelPrizes: GachaRouletteWheelPrize[];
  recentSpins: GachaRouletteSpinRecord[];
  recentDailyClaims: Array<{
    id: string;
    delta: number;
    type: string;
    reason: string | null;
    createdAt: string;
  }>;
  probabilityDisclosure: string;
}

export interface GachaRouletteSpinResult {
  spinId: string;
  operationId: string;
  prizeIndex: number;
  prize: GachaRouletteWheelPrize;
  reward: Record<string, unknown>;
  spinsRemaining: number;
  createdAt: string;
}

export interface AdminGachaRoulettePrize extends GachaRouletteWheelPrize {
  weight: number;
  enabled: boolean;
  probabilityPct: number;
}

export interface AdminGachaRouletteResponse {
  enabled: boolean;
  spinDropChance: number;
  prizes: AdminGachaRoulettePrize[];
  stats: {
    totalSpins: number;
    spinsLast24h: number;
    byCategory: Array<{ category: string; count: number }>;
  };
  history: {
    data: GachaRouletteSpinRecord[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  };
}

export interface GachaFoilExtractFragments {
  foil: string;
  itemId: string;
  itemName: string;
  quantity: number;
}

export interface GachaFoilExtractPreview {
  userCardId: string;
  cardName: string;
  rarity: string;
  edition: number;
  condition: number;
  conditionLabel: string;
  currentFoil: string;
  targetFoil: "NORMAL";
  currentValue: number;
  projectedValue: number;
  currentRankedValue: number;
  projectedRankedValue: number;
  extractorsAvailable: number;
  fragments: GachaFoilExtractFragments | null;
  canExtract: boolean;
  blockedReason: string | null;
}

export interface GachaFoilExtractResult {
  userCardId: string;
  extractedFoil: string;
  foil: "NORMAL";
  value: number;
  rankedValue: number;
  extractorsRemaining: number;
  fragments: GachaFoilExtractFragments;
}

export interface GachaEconomyListingItem {
  id: string;
  userId: string;
  user: { id: string; name: string | null; userName: string | null };
  itemType: "CARD" | "SKIN" | "ITEM";
  quantity?: number;
  price: number;
  status: "ACTIVE" | "SOLD" | "FILLED" | "CANCELLED" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
  item: {
    id: string;
    quantity?: number;
    itemId?: string;
    cardId?: string;
    skinId?: string;
    name?: string;
    image?: string | null;
    imageUrl?: string | null;
    rarity?: string;
    foil?: string;
    condition?: number;
    edition?: number;
    animeTitle?: string | null;
    card?: {
      id: string;
      name: string;
      image?: string | null;
      imageHidden?: boolean;
      rarity: string;
      animeTitle?: string | null;
    };
  };
}

export interface GachaEconomyOrder {
  id: string;
  itemType: "CARD" | "SKIN";
  price: number;
  status: "ACTIVE" | "FILLED" | "CANCELLED" | "EXPIRED";
  expiresAt: string;
  card?: { id: string; name: string; rarity: string } | null;
  skin?: { id: string; name: string; rarity?: string } | null;
}

export interface GachaMarketOffer {
  id: string;
  offeredUserId: string;
  requestedUserId: string;
  offeredItems?: (GachaItemAmount & { name: string })[];
  crystals: number;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  completedAt: string | null;
  offeredUser: { id: string; name: string | null; userName: string | null };
  requestedUser: { id: string; name: string | null; userName: string | null };
  listing: {
    id: string;
    itemType: "CARD" | "SKIN" | "ITEM";
    price: number;
    item: {
      quantity?: number;
      id: string;
      name: string;
      image: string | null;
      rarity: string;
      foil?: string;
      edition?: number;
      condition?: number;
    };
  } | null;
  offeredCards: Array<{
    id: string;
    name: string;
    image: string | null;
    rarity: string;
    foil: string;
    edition: number;
    condition: number;
  }>;
}

export interface GachaEconomyPage<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface GachaEconomyOffer {
  id: string;
  slot: number;
  itemType: "CARD" | "SKIN" | "KEY" | "COMMON_BOX";
  price: number;
  discount: number;
  purchasedAt: string | null;
  revealed: boolean;
  payload?: {
    foil?: string;
    condition?: number;
  } | null;
  card?: {
    id: string;
    name: string;
    image?: string | null;
    rarity?: string;
    imageHidden?: boolean;
    animeTitle?: string | null;
  } | null;
  skin?: {
    id: string;
    name: string;
    imageUrl?: string | null;
    rarity?: string;
  } | null;
}

export interface GachaMarketMission {
  periodStart: string;
  visits: number;
  listingQualified: boolean;
  ready: boolean;
  claimedAt: string | null;
}

export interface GachaMarketHistory {
  median: number | null;
  min: number | null;
  max: number | null;
  volume: number;
}

export interface GachaEconomyOdds {
  versionId: string | null;
  version: number | null;
  boxPrices: Record<GachaBoxTier, number>;
  keyPrice: number;
  dailyBonus: number;
  categories: Record<GachaBoxTier, Record<string, number>>;
  qualities: Record<GachaBoxTier, Record<string, number>>;
  itemKindWeights?: Record<GachaBoxTier, Record<GachaItemKind, number>>;
  essenceKindWeights?: Record<GachaBoxTier, Record<GachaEssenceKind, number>>;
  itemQtyPerQuality?: Record<string, number>;
  foilWeights: Record<string, number>;
  // Pesos de raridade e pity vêm do GachaConfig do admin (fonte do sorteio).
  // pityWeights/pityDays podem ser null se as chaves não estiverem no cache.
  tierWeights: Record<string, number> | null;
  pityWeights: Record<string, number> | null;
  pityDays: number | null;
  crystalPackages: Array<{ id: string; cents: number; crystals: number }>;
}

export interface GachaOwnedSkinCopy {
  id: string;
  skinId: string;
  name: string;
  imageUrl: string;
  rarity: string;
  status: "ACTIVE" | "ESCROW" | "SOLD" | "REMOVED";
}

export interface GachaTradeUpCardResult {
  id: string;
  cardId: string;
  condition: number;
  conditionLabel?: string;
  foil: string;
  edition: number;
  value: number;
  card: {
    id: string;
    name: string;
    rarity: string;
    animeId: string | null;
    editionCounter: number;
    image?: string | null;
    imageHidden?: boolean;
  };
}

export interface GachaTradeUpCardsResponse {
  type: "CARD";
  consumedIds: string[];
  result: GachaTradeUpCardResult;
}

export interface GachaTradeUpSkinResult {
  id: string;
  skinId: string;
  name: string;
  imageUrl: string;
  rarity: string;
}

export interface GachaTradeUpSkinsResponse {
  type: "SKIN";
  consumedIds: string[];
  result: GachaTradeUpSkinResult;
}

/** Preview de giro — sorteio sem ownership (sem edition, sem dono). */
export interface GachaSpinPreview {
  id: string;
  hour: string;
  slot: number;
  condition: number;
  conditionLabel?: string;
  foil: string;
  value: number;
  /** Fragmento bônus ou Giro da Roleta anunciado na prévia. */
  bonusShard?: GachaBonusDropKind | null;
  rouletteSpinGranted?: boolean;
  claimedAt: string | null;
  expiresAt: string;
  createdAt: string;
  pityDue?: boolean;
  card: GachaCardInfo;
}

export interface GachaBypassCheckout {
  reference: string;
  checkoutUrl: string;
  amountCents: number;
}

export type GachaBypassStatus = "PENDING" | "PAID" | "EXPIRED" | "REVERSED";

/** Coleção de cartas com stats. */
export interface GachaCollectionResponse {
  data: GachaPull[];
  stats: {
    total: number;
    totalValue: number;
    /** Pontos de rank efetivos (zerados no reset; campos novos opcionais p/ compat). */
    rankPoints?: number;
    /** Global Points: soma de value das cartas ACTIVE (não muda no reset de rank). */
    globalPoints?: number;
    medals: Array<{ id: string; name: string; version: number }>;
  };
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface GachaProfileShowcase {
  cards: GachaPull[];
  collection: { id: string; name: string; slug: string } | null;
  medals: Array<{ id: string; name: string; version: number }>;
}

/** Saldos efetivos de rank e Global Points de um usuário (admin). */
export interface GachaPointsBalance {
  userId: string;
  rankPoints: number;
  globalPoints: number;
}

export type GachaPointsAdjustmentAction = "GRANT" | "REMOVE";
/** GLOBAL/BOTH legados: o servidor aceita por compat, mas aplica só no rank. */
export type GachaPointsAdjustmentTarget = "RANK" | "GLOBAL" | "BOTH";

export interface GachaPointsAdjustmentResult extends GachaPointsBalance {
  action: GachaPointsAdjustmentAction;
  target: GachaPointsAdjustmentTarget;
  amount: number;
  delta: number;
}

/** Resultado do reset de rank de um usuário (Global Points permanece o das cartas). */
export interface GachaPointsResetResult extends GachaPointsBalance {
  cardsReset: number;
}

/** Resultado do reset de ranking de todos os jogadores (só o rank zera). */
export interface GachaRankingResetResult {
  cardsReset: number;
  usersReset: number;
  rankedSumBefore: number;
}

/** Linha do ranking de colecionadores. */
export interface GachaRankingEntry {
  user: SocialUser;
  totalValue: number;
  pulls: number;
}

export interface GachaEncyclopediaCard {
  id: string;
  name: string;
  image: string | null;
  imageHidden: boolean;
  rarity: string;
  animeId: string | null;
  animeTitle: string | null;
  owned: boolean;
  wishlisted: boolean;
  wishlistPriority: string | null;
}

export interface GachaEncyclopediaOwner {
  id: string;
  name: string | null;
  userName: string | null;
  copies: number;
}

export interface GachaEncyclopediaSet {
  animeId: string | null;
  animeTitle: string;
  animeSlug: string | null;
  total: number;
  owned: number;
  complete: boolean;
  wishlisted: boolean;
}

export interface GachaEncyclopedia {
  view: "cards" | "sets";
  cards: GachaEncyclopediaCard[];
  sets: GachaEncyclopediaSet[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export type WishlistPriority = "LOW" | "NORMAL" | "HIGH";

export interface GachaWishlistCard {
  id: string;
  cardId: string;
  priority: WishlistPriority;
  acceptedFoils: string[];
  minCondition: string | null;
  maxEdition: number | null;
  complete: boolean;
  card: GachaEncyclopediaCard & {
    anime: { id: string; slug: string; title: string } | null;
  };
}

export interface GachaWishlistSet {
  id: string;
  animeId: string | null;
  animeTitle: string;
  priority: WishlistPriority;
  total: number;
  owned: number;
  complete: boolean;
  anime: {
    id: string;
    slug: string;
    title: string;
    coverImage: string | null;
  } | null;
}

export interface GachaWishlistResponse {
  private: boolean;
  isPublic: boolean;
  cards: GachaWishlistCard[];
  sets: GachaWishlistSet[];
  /**
   * Cartas e conjuntos são listas independentes: cada uma tem total e página
   * própria, então a paginação de uma não desloca a da outra.
   */
  meta: {
    cards: number;
    sets: number;
    limit: number;
    cardsPage: number;
    cardsTotalPages: number;
    setsPage: number;
    setsTotalPages: number;
  };
}

export interface GachaWishlistQuery {
  page?: number;
  limit?: number;
  cardsPage?: number;
  setsPage?: number;
  status?: "pending" | "complete";
  priority?: WishlistPriority;
}

/** Carta destaque — setComplete sinaliza conjunto completo (prestígio no perfil). */
export type GachaFeatured = GachaPull & {
  setComplete?: boolean;
  featured?: {
    enabled: boolean;
    claimed: number;
    startedAt: string | null;
    settledAt: string | null;
    ratePercentPerTwoHours: number;
    dailyCapPercent: number;
    accumulationDays: number;
    medal: { id: string; name: string } | null;
  };
};

export interface GachaCollectionProgress {
  id: string;
  name: string;
  slug: string;
  version: number;
  total: number;
  discovered: number;
  percent: number;
  rewards: {
    reward25At: string | null;
    reward50At: string | null;
    reward100At: string | null;
  };
  favorite: boolean;
  pinned: boolean;
}

export interface GachaEngagementPilotDashboard {
  config: { percent: number; startedAt: string };
  cohort: { assigned: number; totalUsers: number };
  economy: {
    emitted: number;
    sinks: number;
    ratio: number | null;
    pause: boolean;
  };
  behavior: {
    earners: number;
    meaningfulUsers: number;
    rewardOnlyUsers: number;
    rewardOnlyRate: number;
    sharedCards: number;
    pause: boolean;
  };
}

export type GachaTradeStatus =
  "PENDING" | "COMPLETED" | "CANCELLED" | "EXPIRED";

export interface GachaTrade {
  id: string;
  status: GachaTradeStatus;
  expiresAt: string;
  createdAt: string;
  completedAt: string | null;
  offeredUserId: string;
  requestedUserId: string;
  offeredUserCardId: string;
  requestedUserCardId: string;
  offeredUserCard: GachaPull;
  requestedUserCard: GachaPull;
  offeredUserCards: GachaPull[];
  requestedUserCards: GachaPull[];
  /** Cristais que o offeredUser reservou enquanto PENDING. */
  crystalsOffered: number;
  /** Cristais que o requestedUser reservou enquanto PENDING. */
  crystalsRequested: number;
  /** Itens reservados pelo offeredUser enquanto PENDING. */
  itemsOffered?: GachaTradeItemAmount[] | null;
  /** Itens reservados pelo requestedUser enquanto PENDING. */
  itemsRequested?: GachaTradeItemAmount[] | null;
  /** Rodada da cadeia de contrapropostas (1 = proposta original). */
  round: number;
  /** Raiz da cadeia de contrapropostas. */
  parentTradeId: string | null;
  closedBy: string | null;
  /** ACCEPTED, CANCELLED, DECLINED, COUNTERED, EXPIRED, CARD_BLOCKED. */
  closedReason: string | null;
}

export interface GachaTradeItemAmount extends GachaItemAmount {
  name: string;
}

/**
 * Item do feed social — união discriminada por `type`:
 *  - post: texto livre de um usuário
 *  - activity: evento público (watch/rating/favorite/comment) com o autor
 */
export type FeedItem =
  | { type: "post"; post: SocialPost }
  | { type: "activity"; event: PublicActivityEvent; user: SocialUser };

/** Resultado da busca/diretório de usuários (GET /users). */
export interface UserSearchResult {
  id: string;
  name: string | null;
  userName: string | null;
  avatar: string | null;
  bio: string | null;
  createdAt: string;
  _count: {
    comments: number;
    ratings: number;
    favorites: number;
    /** Ausente nas listas de follow (/social/followers, /social/following/:id). */
    watchHistories?: number;
  };
  isFollowing: boolean;
}

/** Anime request (community). */
export type FeedbackStatus =
  "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "WONT_FIX" | "COMPLETED" | "REJECTED";

export interface AnimeRequestItem {
  id: string;
  userId: string;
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
  };
  title: string;
  alternativeTitle: string | null;
  notes: string | null;
  status: FeedbackStatus;
  isVipPriority?: boolean;
  voteCount: number;
  hasVoted: boolean;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Site feedback (suggestion/bug). */
export type FeedbackType = "SUGGESTION" | "BUG" | "REQUEST";

export interface SiteFeedbackItem {
  id: string;
  userId: string;
  user: {
    id: string;
    name: string | null;
    userName: string | null;
    avatar: string | null;
  };
  type: FeedbackType;
  title: string;
  description: string;
  status: FeedbackStatus;
  adminNote: string | null;
  upvotes: number;
  createdAt: string;
  updatedAt: string;
}

/** Community curated lists ("Listas" — not gacha collections). */
export interface CommunityListOwner {
  id: string;
  name: string | null;
  userName: string | null;
  avatar: string | null;
  role?: string;
  vipTier?: string | null;
  vipExpiresAt?: string | null;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

export interface CommunityListAnimePreview {
  id: string;
  slug: string;
  title: string;
  coverImage: string | null;
  bannerImage?: string | null;
  posterImage?: string | null;
  format?: string | null;
  audio?: string | null;
  rating?: number | null;
  episodes?: { id: string }[];
  episodeCount?: number;
}

export interface CommunityListItem {
  id: string;
  order: number;
  note: string | null;
  createdAt: string;
  anime: CommunityListAnimePreview;
}

export interface CommunityListSummary {
  isCollaborative: boolean;
  id: string;
  slug: string;
  title: string;
  description: string | null;
  isPublic: boolean;
  views: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  owner: CommunityListOwner;
  _count: { items: number; likes: number; saves: number };
  items: { anime: CommunityListAnimePreview }[];
  /** Sprint 2A: up to 4 pre-extracted cover URLs for mosaic cards. */
  mosaicCovers?: string[];
}

export interface CommunityListDetail extends CommunityListSummary {
  items: CommunityListItem[];
  collaborators: { userId: string; role: string; user: CommunityListOwner }[];
  liked: boolean;
  saved: boolean;
  canEdit: boolean;
}

export interface CommunityListListResponse {
  data: CommunityListSummary[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
