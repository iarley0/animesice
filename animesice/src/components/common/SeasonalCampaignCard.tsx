"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { api } from "@/lib/api";
import { sanitizeCampaignHref } from "@/lib/campaign-href";

export function SeasonalCampaignCard() {
  const [campaign, setCampaign] = useState<Awaited<ReturnType<typeof api.getCurrentSeasonalEvent>>["campaign"] | null>(null);

  useEffect(() => {
    let active = true;
    api.getCurrentSeasonalEvent().then((event) => {
      if (active) setCampaign(event.campaign);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const safeHref = sanitizeCampaignHref(campaign?.href);
  if (!campaign?.enabled || !safeHref || !campaign.title) return null;
  return (
    <Link
      href={safeHref}
      aria-label={`${campaign.title}: ${campaign.ctaLabel}`}
      className="flex min-h-11 items-center justify-between gap-4 border-l-2 border-blood/60 bg-panel/60 px-4 py-4 text-snow transition-colors hover:bg-blood/10 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood"
    >
      <span>
        <span className="block font-mono text-caption font-medium uppercase tracking-wider text-blood">{campaign.title}</span>
        <span className="mt-1 block text-body-sm">{campaign.description}</span>
      </span>
      <span className="shrink-0 font-mono text-caption text-blood">{campaign.ctaLabel}</span>
    </Link>
  );
}
