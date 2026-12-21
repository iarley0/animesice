"use client";

import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { useAuth } from "@/lib/auth-context";
import { Avatar } from "@/components/common/Avatar";
import { displayName } from "@/lib/displayName";

function Glyph({ d, active }: { d: string; active: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={d}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  const { user } = useAuth();

  if (
    pathname === "/gacha" ||
    pathname.startsWith("/gacha/") ||
    /\/mangas\/[^/]+\/ler\//.test(pathname)
  )
    return null;

  const tabs = [
    {
      href: "/mangas",
      label: "Mangás",
      match: (p: string) =>
        p.startsWith("/mangas") || p === "/biblioteca-mangas",
      icon: (active: boolean) => (
        <Glyph
          active={active}
          d="M4 4h16v16H4zM8 4v16M12 8h5M12 12h5M12 16h5"
        />
      ),
    },
    {
      href: "/inicio",
      label: "Início",
      match: (p: string) => p === "/inicio",
      icon: (active: boolean) => (
        <Glyph
          active={active}
          d="M4 11.5 12 4l8 7.5M6 10v9a1 1 0 0 0 1 1h3v-5h4v5h3a1 1 0 0 0 1-1v-9"
        />
      ),
    },
    {
      href: "/buscar",
      label: "Buscar",
      match: (p: string) => p.startsWith("/buscar"),
      icon: (active: boolean) => (
        <Glyph
          active={active}
          d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4.35-4.35"
        />
      ),
    },
    {
      href: "/calendario",
      label: "Agenda",
      match: (p: string) => p.startsWith("/calendario"),
      icon: (active: boolean) => (
        <Glyph
          active={active}
          d="M4 8h16M6 4v3M18 4v3M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"
        />
      ),
    },
    {
      href: "/biblioteca",
      label: "Biblioteca",
      match: (p: string) => p === "/biblioteca" || p.startsWith("/biblioteca/"),
      icon: (active: boolean) => (
        <Glyph
          active={active}
          d="M5 4h4v16H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM11 4h4v16h-4zM17 4h1a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-1z"
        />
      ),
    },
  ];

  const profileHref = user ? "/settings" : "/login";
  const profileActive =
    pathname.startsWith("/settings") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/me");

  const allItems = [
    ...tabs,
    {
      href: profileHref,
      label: user ? "Perfil" : "Entrar",
      match: () => profileActive,
      icon: null,
    },
  ];
  const activeIndex = Math.max(
    0,
    allItems.findIndex((t) => t.match(pathname)),
  );

  return (
    <nav
      aria-label="Navegação inferior"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-ink sm:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div
        className="relative grid"
        style={{
          gridTemplateColumns: `repeat(${allItems.length}, minmax(0, 1fr))`,
        }}
      >
        {/* Active indicator bar */}
        {activeIndex >= 0 && (
          <div
            className="tab-active-bar"
            style={{
              left: `${(activeIndex / allItems.length) * 100 + 1}%`,
              width: `${100 / allItems.length - 2}%`,
            }}
          />
        )}

        {allItems.map((tab) => {
          const active = tab.match(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors hover:text-ice focus-visible:-outline-offset-2 active:bg-ice/10 ${
                active ? "text-ice" : "text-mist"
              }`}
            >
              {tab.icon ? (
                tab.icon(active)
              ) : user ? (
                <Avatar name={displayName(user)} src={user.avatar} size={20} />
              ) : (
                <Glyph
                  active={active}
                  d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c1.5-3.5 4.7-5.5 8-5.5s6.5 2 8 5.5"
                />
              )}
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
