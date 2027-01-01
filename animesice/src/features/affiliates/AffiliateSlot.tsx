"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { isAdFreeCookiePresent } from "@/lib/monetization";
import { useVipStatus } from "@/features/vip/useVipStatus";
import type {
  AffiliateOfferPublic,
  AffiliatePlacement,
} from "@/types/affiliates";
import { AffiliateCard } from "./AffiliateCard";

interface AffiliateSlotProps {
  placement: AffiliatePlacement;
  animeId?: string;
  animeSlug?: string;
  limit?: number;
  className?: string;
}

export function AffiliateSlot({
  placement,
  animeId,
  animeSlug,
  limit = 1,
  className = "",
}: AffiliateSlotProps) {
  const { hasAdFree } = useVipStatus();
  const [offers, setOffers] = useState<AffiliateOfferPublic[]>([]);
  const [adFreeCookie, setAdFreeCookie] = useState(false);

  useEffect(() => {
    setAdFreeCookie(isAdFreeCookiePresent());
  }, []);

  const suppressed = hasAdFree || adFreeCookie;

  useEffect(() => {
    if (suppressed) {
      setOffers([]);
      return;
    }

    let active = true;
    const params = new URLSearchParams();
    params.set("placement", placement);
    params.set("limit", String(Math.min(Math.max(limit, 1), 4)));
    if (animeId) params.set("animeId", animeId);
    else if (animeSlug) params.set("animeSlug", animeSlug);

    request<AffiliateOfferPublic[]>(`/affiliates?${params.toString()}`)
      .then((data) => {
        if (active && Array.isArray(data)) {
          setOffers(data);
        }
      })
      .catch(() => {
        if (active) setOffers([]);
      });

    return () => {
      active = false;
    };
  }, [placement, animeId, animeSlug, limit, suppressed]);

  if (suppressed || offers.length === 0) return null;

  return (
    <div className={`space-y-3 ${className}`}>
      {offers.map((offer) => (
        <AffiliateCard key={offer.id} offer={offer} />
      ))}
    </div>
  );
}
