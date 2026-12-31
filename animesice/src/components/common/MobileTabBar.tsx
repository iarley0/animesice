"use client";

import { useRef, useState } from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import {
  MOBILE_TABS,
  isMoreRoute,
  isNavPathActive,
  shouldHideMobileTabBar,
} from "@/lib/nav-config";
import { MobileMoreSheet, NavGlyph } from "@/components/common/MobileMoreSheet";

export function MobileTabBar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);

  if (shouldHideMobileTabBar(pathname)) {
    return null;
  }

  const moreActive = moreOpen || isMoreRoute(pathname);
  const activeIndex = moreActive
    ? MOBILE_TABS.length - 1
    : MOBILE_TABS.findIndex(
        (tab) => tab.href !== null && isNavPathActive(pathname, tab.href),
      );

  return (
    <>
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-ink sm:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="relative grid grid-cols-5">
          {activeIndex >= 0 && (
            <div
              className="tab-active-bar"
              style={{
                left: `${(activeIndex / MOBILE_TABS.length) * 100 + 1}%`,
                width: `${100 / MOBILE_TABS.length - 2}%`,
              }}
            />
          )}

          {MOBILE_TABS.map((tab) => {
            if (tab.href === null) {
              return (
                <button
                  key={tab.id}
                  ref={moreButtonRef}
                  type="button"
                  aria-expanded={moreOpen}
                  aria-haspopup="dialog"
                  aria-controls="mobile-more-sheet"
                  data-active={moreActive || undefined}
                  onClick={() => setMoreOpen((prev) => !prev)}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice active:bg-ice/10 motion-reduce:transition-none [touch-action:manipulation] ${
                    moreActive ? "text-ice" : "text-mist"
                  }`}
                >
                  <NavGlyph icon={tab.icon} size={20} active={moreActive} />
                  <span>{tab.label}</span>
                </button>
              );
            }

            const isCurrentPage = isNavPathActive(pathname, tab.href);
            const active = !moreActive && isCurrentPage;
            return (
              <Link
                key={tab.id}
                href={tab.href}
                aria-current={isCurrentPage ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice active:bg-ice/10 motion-reduce:transition-none ${
                  active ? "text-ice" : "text-mist"
                }`}
              >
                <NavGlyph icon={tab.icon} size={20} active={active} />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <MobileMoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        triggerRef={moreButtonRef}
      />
    </>
  );
}
