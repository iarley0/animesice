"use client";

import { useCallback } from "react";
import { API_URL } from "@/lib/api";
import {
  AFFILIATE_PROVIDER_DEFAULT_CTA,
  AFFILIATE_PROVIDER_LABELS,
  type AffiliateOfferPublic,
} from "@/types/affiliates";

interface AffiliateCardProps {
  offer: AffiliateOfferPublic;
  preview?: boolean;
  className?: string;
}

export function AffiliateCard({
  offer,
  preview = false,
  className = "",
}: AffiliateCardProps) {
  const providerLabel = AFFILIATE_PROVIDER_LABELS[offer.provider] ?? "Amazon";
  const ctaText =
    offer.badge?.trim() ||
    AFFILIATE_PROVIDER_DEFAULT_CTA[offer.provider] ||
    "Ver oferta";

  const handleTrackClick = useCallback(() => {
    if (preview || !offer.id) return;
    const endpoint = `${API_URL}/affiliates/${encodeURIComponent(offer.id)}/click`;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const sent = navigator.sendBeacon(endpoint);
        if (sent) return;
      }
    } catch {
      // Fallback to fetch keepalive below
    }
    try {
      void fetch(endpoint, {
        method: "POST",
        keepalive: true,
        credentials: "omit",
      }).catch(() => {});
    } catch {
      // Ignore tracking errors
    }
  }, [offer.id, preview]);

  const safeHref = offer.affiliateUrl.startsWith("https://")
    ? offer.affiliateUrl
    : "#";

  return (
    <aside
      aria-label={`Oferta recomendada: ${offer.title}`}
      className={`group flex flex-col gap-4 border border-hairline bg-panel/70 p-4 transition-colors motion-reduce:transition-none sm:flex-row sm:items-center ${className}`}
    >
      {offer.imageUrl && offer.imageUrl.startsWith("https://") && (
        <div className="h-24 w-24 shrink-0 overflow-hidden border border-hairline/70 bg-ink">
          <img
            src={offer.imageUrl}
            alt={offer.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
          />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="border border-ice/40 bg-ice/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ice">
            Link de afiliado
          </span>
          <span className="font-mono text-[11px] uppercase tracking-wider text-mist">
            {providerLabel}
          </span>
        </div>

        <h3 className="truncate font-display text-display-sm text-snow">
          {offer.title}
        </h3>

        {offer.subtitle && (
          <p className="mt-1 line-clamp-2 text-body-sm text-mist">
            {offer.subtitle}
          </p>
        )}
      </div>

      <div className="shrink-0">
        {preview ? (
          <button
            type="button"
            disabled
            className="btn-ice inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 opacity-80 sm:w-auto"
          >
            {ctaText}
          </button>
        ) : (
          <a
            href={safeHref}
            target="_blank"
            rel="sponsored noopener noreferrer"
            onClick={handleTrackClick}
            className="btn-ice inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice sm:w-auto"
          >
            {ctaText}
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M7 17L17 7" />
              <path d="M7 7h10v10" />
            </svg>
          </a>
        )}
      </div>
    </aside>
  );
}
