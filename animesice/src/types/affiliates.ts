export type AffiliateProvider =
  | "AMAZON"
  | "SHOPEE"
  | "MERCADO_LIVRE"
  | "CUSTOM";

export type AffiliatePlacement = "ANIME_DETAIL" | "MANGA_READER" | "GLOBAL";

export interface AffiliateAnimeSummary {
  id: string;
  slug: string;
  title: string;
  coverImage: string | null;
}

export interface AffiliateOfferPublic {
  id: string;
  title: string;
  description: string | null;
  url: string;
  imageUrl: string | null;
  provider: AffiliateProvider;
  placement: AffiliatePlacement;
  ctaLabel: string | null;
  animeId: string | null;
}

export interface AffiliateOfferAdmin extends AffiliateOfferPublic {
  active: boolean;
  priority: number;
  clickCount: number;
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
    limit: number;
    totalPages: number;
  };
}

export interface CreateAffiliateOfferPayload {
  title: string;
  description?: string | null;
  url: string;
  imageUrl?: string | null;
  provider: AffiliateProvider;
  placement: AffiliatePlacement;
  animeId?: string | null;
  ctaLabel?: string | null;
  active?: boolean;
  priority?: number;
}

export type UpdateAffiliateOfferPayload = Partial<CreateAffiliateOfferPayload>;

export const AFFILIATE_PROVIDER_LABELS: Record<AffiliateProvider, string> = {
  AMAZON: "Amazon",
  SHOPEE: "Shopee",
  MERCADO_LIVRE: "Mercado Livre",
  CUSTOM: "Parceiro",
};

export const AFFILIATE_PROVIDER_DEFAULT_CTA: Record<AffiliateProvider, string> = {
  AMAZON: "Ver na Amazon",
  SHOPEE: "Ver na Shopee",
  MERCADO_LIVRE: "Ver no Mercado Livre",
  CUSTOM: "Ver oferta",
};

export const AFFILIATE_PLACEMENT_LABELS: Record<AffiliatePlacement, string> = {
  ANIME_DETAIL: "Página do anime",
  MANGA_READER: "Leitor de mangá",
  GLOBAL: "Global (fallback)",
};
