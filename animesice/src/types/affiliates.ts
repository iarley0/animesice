export type AffiliateProvider = "AMAZON" | "SHOPEE";

export type AffiliatePlacement = "CATALOG" | "MANGA_READER" | "BOTH";

export interface AffiliateAnimeSummary {
  id: string;
  title: string;
  slug: string;
}

export interface AffiliateOfferPublic {
  id: string;
  animeId: string | null;
  provider: AffiliateProvider;
  placement: AffiliatePlacement;
  title: string;
  subtitle: string | null;
  badge: string | null;
  imageUrl: string;
  affiliateUrl: string;
}

export interface AffiliateOfferAdmin extends AffiliateOfferPublic {
  priority: number;
  active: boolean;
  clicks: number;
  createdAt: string;
  updatedAt: string;
  anime: AffiliateAnimeSummary | null;
}

export interface AffiliateStatsResponse {
  total: number;
  active: number;
  inactive: number;
  totalClicks: number;
  byProvider: Array<{
    provider: AffiliateProvider;
    count: number;
    clicks: number;
  }>;
}

export interface AffiliateAdminListResponse {
  data: AffiliateOfferAdmin[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface CreateAffiliateOfferPayload {
  animeId?: string | null;
  provider: AffiliateProvider;
  placement?: AffiliatePlacement;
  title: string;
  subtitle?: string | null;
  badge?: string | null;
  imageUrl: string;
  affiliateUrl: string;
  priority?: number;
  active?: boolean;
}

export type UpdateAffiliateOfferPayload = Partial<CreateAffiliateOfferPayload>;

export const AFFILIATE_PROVIDER_LABELS: Record<AffiliateProvider, string> = {
  AMAZON: "Amazon",
  SHOPEE: "Shopee",
};

export const AFFILIATE_PROVIDER_DEFAULT_CTA: Record<AffiliateProvider, string> = {
  AMAZON: "Ver na Amazon",
  SHOPEE: "Ver na Shopee",
};

export const AFFILIATE_PLACEMENT_LABELS: Record<AffiliatePlacement, string> = {
  CATALOG: "Catálogo / Anime",
  MANGA_READER: "Leitor de mangá",
  BOTH: "Ambos",
};
