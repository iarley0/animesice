"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { useAuth } from "@/lib/auth-context";
import { isPrivileged } from "@/lib/role";
import { displayName } from "@/lib/displayName";
import {
  COMMUNITY_LINKS,
  DESKTOP_DIRECT_LINKS,
  isCommunityRoute,
  isNavPathActive,
} from "@/lib/nav-config";
import { Avatar } from "@/components/common/Avatar";
import { NavGlyph } from "@/components/common/MobileMoreSheet";

export { MobileMoreSheet } from "@/components/common/MobileMoreSheet";

const COMMUNITY_MENU_ID = "community-nav-menu";
const COMMUNITY_TRIGGER_ID = "community-nav-trigger";

export function SiteNav() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [communityOpen, setCommunityOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const communityWrapperRef = useRef<HTMLDivElement | null>(null);
  const communityButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusRef = useRef<"first" | "last" | null>(null);
  const prevPathnameRef = useRef(pathname);

  const getMenuItems = useCallback((): HTMLElement[] => {
    if (!menuRef.current) return [];
    return Array.from(
      menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
  }, []);

  const focusMenuItem = useCallback(
    (position: "first" | "last") => {
      const items = getMenuItems();
      if (items.length === 0) return;
      const target = position === "first" ? items[0] : items[items.length - 1];
      target?.focus();
    },
    [getMenuItems],
  );

  // Foca o primeiro/último item quando o menu foi aberto por teclado.
  useEffect(() => {
    if (!communityOpen || !pendingFocusRef.current) return;
    const target = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const rafId = requestAnimationFrame(() => focusMenuItem(target));
    return () => cancelAnimationFrame(rafId);
  }, [communityOpen, focusMenuItem]);

  // Fecha dropdown ao clicar fora ou pressionar Escape.
  useEffect(() => {
    if (!communityOpen) return;

    function onMouseDown(e: MouseEvent) {
      if (
        communityWrapperRef.current &&
        !communityWrapperRef.current.contains(e.target as Node)
      ) {
        setCommunityOpen(false);
      }
    }

    function onDocumentKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        const focusInside = Boolean(
          communityWrapperRef.current?.contains(document.activeElement),
        );
        setCommunityOpen(false);
        if (focusInside) {
          communityButtonRef.current?.focus();
        }
      }
    }

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onDocumentKeyDown);
    };
  }, [communityOpen]);

  // Fecha dropdown ao trocar de rota.
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      setCommunityOpen(false);
    }
  }, [pathname]);

  function handleTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (communityOpen) {
        focusMenuItem("first");
      } else {
        pendingFocusRef.current = "first";
        setCommunityOpen(true);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (communityOpen) {
        focusMenuItem("last");
      } else {
        pendingFocusRef.current = "last";
        setCommunityOpen(true);
      }
    } else if ((e.key === "Enter" || e.key === " ") && !communityOpen) {
      pendingFocusRef.current = "first";
    } else if (e.key === "Escape" && communityOpen) {
      e.preventDefault();
      setCommunityOpen(false);
      communityButtonRef.current?.focus();
    }
  }

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = getMenuItems();
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLElement);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setCommunityOpen(false);
      communityButtonRef.current?.focus();
    }
  }

  function handleCommunityBlur(e: FocusEvent<HTMLDivElement>) {
    const nextTarget = e.relatedTarget as Node | null;
    if (
      nextTarget &&
      communityWrapperRef.current &&
      !communityWrapperRef.current.contains(nextTarget)
    ) {
      setCommunityOpen(false);
    }
  }

  const communityActive = isCommunityRoute(pathname);
  const libraryActive = isNavPathActive(pathname, "/biblioteca");
  const adminActive = isNavPathActive(pathname, "/admin");
  const profileActive = isNavPathActive(pathname, "/configuracoes");

  return (
    <nav
      ref={navRef}
      className="hidden border-b border-hairline bg-ink sm:block"
      aria-label="Navegação principal do AnimesIce"
    >
      <div className="mx-auto flex max-w-shelf items-stretch gap-0.5 px-4 md:gap-1">
        {DESKTOP_DIRECT_LINKS.map((link) => {
          const isActive = isNavPathActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-11 items-center border-b-2 px-2 py-2.5 font-mono text-caption uppercase tracking-wider transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none md:px-3 md:text-body-sm ${
                isActive
                  ? "border-ice text-ice"
                  : "border-transparent text-mist hover:text-ice"
              }`}
            >
              {link.title}
            </Link>
          );
        })}

        {/* Único menu dropdown: Comunidade */}
        <div
          ref={communityWrapperRef}
          className="relative"
          onBlur={handleCommunityBlur}
        >
          <button
            ref={communityButtonRef}
            id={COMMUNITY_TRIGGER_ID}
            type="button"
            aria-expanded={communityOpen}
            aria-haspopup="menu"
            aria-controls={COMMUNITY_MENU_ID}
            data-open={communityOpen}
            onClick={() => setCommunityOpen((prev) => !prev)}
            onKeyDown={handleTriggerKeyDown}
            className={`flex min-h-11 items-center gap-1.5 border-x border-b-2 px-2 py-2.5 font-mono text-caption uppercase tracking-wider transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none md:px-3 md:text-body-sm ${
              communityOpen
                ? "border-x-hairline border-b-ice bg-panel text-ice"
                : communityActive
                  ? "border-x-transparent border-b-ice text-ice"
                  : "border-x-transparent border-b-transparent text-mist hover:text-ice"
            }`}
          >
            Comunidade
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              aria-hidden="true"
              className={`transition-transform motion-reduce:transition-none ${communityOpen ? "rotate-180" : ""}`}
            >
              <path
                d="M2 3.5L5 6.5L8 3.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {communityOpen && (
            <div
              ref={menuRef}
              id={COMMUNITY_MENU_ID}
              role="menu"
              aria-labelledby={COMMUNITY_TRIGGER_ID}
              className="absolute left-0 top-full z-50 min-w-48 border border-hairline bg-panel py-1 shadow-lg shadow-black/40"
              onKeyDown={handleMenuKeyDown}
            >
              {COMMUNITY_LINKS.map((link) => {
                const isActive =
                  !link.external && isNavPathActive(pathname, link.href);
                const itemClassName = `flex min-h-11 items-center gap-2.5 border-l-2 px-4 py-2 font-mono text-body-sm transition-[border-color,background-color,color,transform] duration-200 hover:translate-x-1 hover:border-ice hover:bg-slate hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none motion-reduce:hover:translate-x-0 ${
                  isActive
                    ? "border-ice bg-slate/50 text-ice"
                    : "border-transparent text-mist"
                }`;
                const content = (
                  <>
                    <NavGlyph icon={link.icon} size={16} active={isActive} />
                    <span>{link.title}</span>
                    {link.external && (
                      <span className="sr-only"> (abre em uma nova aba)</span>
                    )}
                  </>
                );

                if (link.external) {
                  return (
                    <a
                      key={link.href}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setCommunityOpen(false)}
                      className={itemClassName}
                    >
                      {content}
                    </a>
                  );
                }

                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    role="menuitem"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setCommunityOpen(false)}
                    className={itemClassName}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Utilitários discretos à direita */}
        <div className="ml-auto flex items-stretch gap-0.5 md:gap-1">
          <Link
            href="/biblioteca"
            aria-current={libraryActive ? "page" : undefined}
            aria-label="Biblioteca"
            title="Biblioteca"
            className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 font-mono text-caption uppercase tracking-wider transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none lg:px-3 lg:text-body-sm ${
              libraryActive
                ? "border-ice text-ice"
                : "border-transparent text-mist hover:text-ice"
            }`}
          >
            <NavGlyph icon="biblioteca" size={16} active={libraryActive} />
            <span className="hidden lg:inline">Biblioteca</span>
          </Link>

          {isPrivileged(user) && (
            <Link
              href="/admin"
              aria-current={adminActive ? "page" : undefined}
              aria-label="Admin"
              title="Admin"
              className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 font-mono text-caption uppercase tracking-wider transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none lg:px-3 lg:text-body-sm ${
                adminActive
                  ? "border-ice text-ice"
                  : "border-transparent text-mist hover:text-ice"
              }`}
            >
              <NavGlyph icon="admin" size={16} active={adminActive} />
              <span className="hidden lg:inline">Admin</span>
            </Link>
          )}

          {user ? (
            <Link
              href="/configuracoes"
              aria-current={profileActive ? "page" : undefined}
              aria-label={`Perfil e configurações de ${displayName(user)}`}
              title={displayName(user)}
              className={`flex min-h-11 min-w-11 items-center justify-center gap-2 border-b-2 px-2 py-2.5 font-mono text-caption tracking-wider transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none lg:px-3 lg:text-body-sm ${
                profileActive
                  ? "border-ice text-ice"
                  : "border-transparent text-mist hover:text-ice"
              }`}
            >
              <Avatar name={displayName(user)} src={user.avatar} size={24} />
              <span className="hidden max-w-36 truncate normal-case lg:inline">
                {displayName(user)}
              </span>
            </Link>
          ) : (
            <Link
              href="/entrar"
              className="flex min-h-11 items-center justify-center border-b-2 border-transparent px-2 py-2.5 font-mono text-caption uppercase tracking-wider text-mist transition-colors hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none md:hidden"
            >
              Entrar
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
