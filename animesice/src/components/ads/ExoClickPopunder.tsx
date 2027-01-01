"use client";

import { useEffect, useState } from "react";
import { usePathname } from "@/runtime/navigation";
import { useVipStatus } from "@/features/vip/useVipStatus";
import type { PublicSettings } from "@/lib/api";
import {
  EXOCLICK_POPMAGIC_SCRIPT,
  EXOCLICK_POPUNDER_ZONE_ID,
} from "@/lib/exoclick-popmagic";
import {
  MONETAG_DEFAULT_ZONE,
  MONETAG_SCRIPT_URL,
  fetchPublicMonetizationSettings,
  isEligibleForDesktopPopunder,
  isEligibleForMonetag,
  isEligibleForPreroll,
  syncExoClickClientHints,
} from "@/lib/monetization";

declare global {
  interface Window {
    __animesiceExoPopLoaded?: boolean;
    __animesiceMonetagLoaded?: boolean;
  }
}

export function ExoClickPopunder() {
  const pathname = usePathname();
  const { hasAdFree } = useVipStatus();
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    fetchPublicMonetizationSettings().then((data) => {
      if (!active) return;
      setSettings(data);
      setSettingsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated || !settingsLoaded) return;

    const canPreroll =
      settings !== null &&
      isEligibleForPreroll({
        pathname,
        hasAdFree,
        enabled: settings.exoclickPrerollEnabled,
        mobileEnabled: settings.exoclickPrerollMobileEnabled,
      });

    const canPopunder =
      settings !== null &&
      isEligibleForDesktopPopunder({
        pathname,
        hasAdFree,
        enabled: settings.exoclickPopunderDesktopEnabled,
      });

    const canMonetag =
      settings !== null &&
      isEligibleForMonetag({
        pathname,
        hasAdFree,
        enabled: settings.monetagEnabled,
      });

    syncExoClickClientHints({
      magsrv: canPreroll,
      pemsrv: canPopunder,
    });

    if (canPopunder && !window.__animesiceExoPopLoaded) {
      window.__animesiceExoPopLoaded = true;
      const script = document.createElement("script");
      script.type = "application/javascript";
      script.setAttribute(
        "data-exoclick-popunder",
        String(EXOCLICK_POPUNDER_ZONE_ID),
      );
      script.textContent = EXOCLICK_POPMAGIC_SCRIPT;
      document.body.appendChild(script);
    }

    if (canMonetag && !window.__animesiceMonetagLoaded) {
      window.__animesiceMonetagLoaded = true;
      const script = document.createElement("script");
      script.src = MONETAG_SCRIPT_URL;
      script.async = true;
      script.setAttribute("data-zone", MONETAG_DEFAULT_ZONE);
      document.body.appendChild(script);
    }
  }, [hydrated, settingsLoaded, settings, pathname, hasAdFree]);

  return null;
}
