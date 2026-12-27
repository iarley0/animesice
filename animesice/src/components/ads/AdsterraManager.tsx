"use client";

import { useEffect, useState } from "react";
import { usePathname } from "@/runtime/navigation";
import { useVipStatus } from "@/features/vip/useVipStatus";
import {
  injectAdsterraScript,
  isAdFreeCookiePresent,
  isAdsterraRouteSuppressed,
  isDesktopPopunderEligible,
  removeOwnedAdsterraScripts,
} from "@/lib/adsterra";

export function AdsterraManager() {
  const pathname = usePathname();
  const { hasAdFree } = useVipStatus();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    const adFree = hasAdFree || isAdFreeCookiePresent();
    const suppressed = isAdsterraRouteSuppressed(pathname);

    if (adFree || suppressed) {
      removeOwnedAdsterraScripts();
      return;
    }

    injectAdsterraScript("socialBar");

    if (isDesktopPopunderEligible()) {
      injectAdsterraScript("popunder");
    } else {
      const popunder = document.querySelector('script[data-adsterra="popunder"]');
      popunder?.parentNode?.removeChild(popunder);
    }

    return () => {
      // No teardown on same-route re-render unless transitioning to suppressed/adfree above.
    };
  }, [hydrated, pathname, hasAdFree]);

  return null;
}
