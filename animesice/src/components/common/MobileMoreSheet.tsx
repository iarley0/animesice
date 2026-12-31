"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import Link from "@/runtime/link";
import { usePathname } from "@/runtime/navigation";
import { useAuth } from "@/lib/auth-context";
import { isPrivileged } from "@/lib/role";
import { displayName } from "@/lib/displayName";
import {
  MORE_SHEET_SECTIONS,
  getMoreAccountLinks,
  isNavPathActive,
  type NavIconKey,
  type NavItemConfig,
} from "@/lib/nav-config";
import { Avatar } from "@/components/common/Avatar";
import { DiscordIcon } from "@/components/common/DiscordIcon";

const GHOST_WINDOW_MS = 350;
const CLOSE_ANIMATION_MS = 200;

const ICON_PATHS: Record<Exclude<NavIconKey, "discord">, string> = {
  home: "M4 11.5 12 4l8 7.5M6 10v9a1 1 0 0 0 1 1h3v-5h4v5h3a1 1 0 0 0 1-1v-9",
  buscar: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4.35-4.35",
  calendario:
    "M4 8h16M6 4v3M18 4v3M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z",
  mangas: "M4 4h16v16H4zM8 4v16M12 8h5M12 12h5M12 16h5",
  biblioteca:
    "M5 4h4v16H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM11 4h4v16h-4zM17 4h1a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-1z",
  salas: "M4 5h16v10H4zM8 19h8M12 15v4M9 9.5l5 2.5-5 2.5V9.5Z",
  gacha: "M12 3l7 9-7 9-7-9zM12 3v18M5 12h14",
  feed: "M4 6h16M4 12h16M4 18h10M16 18h4M18 16v4",
  listas: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  clubes:
    "M9 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c1-3 3.5-4.5 7-4.5s6 1.5 7 4.5M16 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM15 14c2.5.5 4.5 2.5 5 6",
  ranking:
    "M5 16V5M5 5l2.5 2.5M5 5 2.5 7.5M12 19V9M12 9l2.5 2.5M12 9l-2.5 2.5M19 16V5M19 5l2.5 2.5M19 5l-2.5 2.5",
  evento:
    "M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z",
  blog: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  pedidos: "M4 6h12v12H4zM16 10h3l1 2v6h-4M7 10h6M7 14h4",
  sugestoes: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z",
  vip: "M5 18h14v2H5v-2Zm-.5-3L2.5 6l5.5 4 4-6 4 6 5.5-4-2 9h-15Z",
  doacoes: "M12 21s-8-4.5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6.5-8 11-8 11Z",
  config:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
  admin: "M12 3 4 7v6c0 4 3 7 8 8 5-1 8-4 8-8V7l-8-4ZM9 12l2 2 4-4",
  login: "M15 12H3M11 8l-4 4 4 4M11 4h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6",
  register: "M12 5v14M5 12h14M9 12a6 6 0 1 0 12 0 6 6 0 0 0-12 0z",
  mais: "M4 6h16M4 12h16M4 18h16",
};

export function NavGlyph({
  icon,
  size = 18,
  active = false,
}: {
  icon: NavIconKey;
  size?: number;
  active?: boolean;
}) {
  if (icon === "discord") {
    return <DiscordIcon size={size} />;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={ICON_PATHS[icon]}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface MobileMoreSheetProps {
  open: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

export function MobileMoreSheet({
  open,
  onClose,
  triggerRef,
}: MobileMoreSheetProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [closing, setClosing] = useState(false);
  const openingAt = useRef(0);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const prevPathnameRef = useRef(pathname);

  const requestClose = useCallback(
    (opts?: { force?: boolean; restoreFocus?: boolean }) => {
      if (!opts?.force && Date.now() - openingAt.current < GHOST_WINDOW_MS) {
        return;
      }
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setClosing(true);
      const shouldRestoreFocus = opts?.restoreFocus ?? false;
      closeTimerRef.current = setTimeout(() => {
        setClosing(false);
        closeTimerRef.current = null;
        onClose();
        if (shouldRestoreFocus) {
          requestAnimationFrame(() => triggerRef?.current?.focus());
        }
      }, CLOSE_ANIMATION_MS);
    },
    [onClose, triggerRef],
  );

  // Marca instante de abertura (anti-ghost-click) e move foco inicial para o botão fechar.
  useEffect(() => {
    if (!open) {
      setClosing(false);
      return;
    }
    openingAt.current = Date.now();
    const rafId = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  // Trava o scroll do body enquanto o bottom sheet está aberto.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // Limpa timer pendente ao desmontar.
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Fecha com Escape (devolvendo foco ao botão Mais) e mantém Tab dentro do dialog modal.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose({ force: true, restoreFocus: true });
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (active === first || !sheetRef.current.contains(active)) {
            e.preventDefault();
            last?.focus();
          }
        } else if (active === last || !sheetRef.current.contains(active)) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, requestClose]);

  // Fecha automaticamente apenas quando pathname muda de verdade.
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      if (open) {
        requestClose({ force: true, restoreFocus: false });
      }
    }
  }, [pathname, open, requestClose]);

  if (!open) return null;

  const accountLinks = getMoreAccountLinks({
    authenticated: Boolean(user),
    privileged: isPrivileged(user),
  });

  const sections: {
    id: string;
    title: string;
    links: readonly NavItemConfig[];
  }[] = [
    ...MORE_SHEET_SECTIONS,
    { id: "conta", title: "Conta / Perfil", links: accountLinks },
  ];

  const handleBackdropClick = () =>
    requestClose({ force: false, restoreFocus: true });
  const handleCloseButtonClick = () =>
    requestClose({ force: true, restoreFocus: true });
  const handleLinkClick = () =>
    requestClose({ force: false, restoreFocus: false });

  return (
    <div className="fixed inset-0 z-[90] sm:hidden">
      <button
        type="button"
        aria-label="Fechar menu"
        tabIndex={-1}
        className={`nav-backdrop absolute inset-0 h-full w-full bg-black/60 backdrop-blur-sm [touch-action:manipulation] ${closing ? "closing" : ""}`}
        onClick={handleBackdropClick}
      />

      <div
        ref={sheetRef}
        id="mobile-more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Mais opções"
        className={`nav-sheet absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto border-t border-hairline bg-ink [touch-action:pan-y] ${closing ? "closing" : ""}`}
      >
        {/* Alça visual */}
        <div className="flex justify-center pt-3 pb-1" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-hairline" />
        </div>

        {/* Cabeçalho do sheet */}
        <div className="flex items-center justify-between px-4 pb-2">
          <h2 className="font-mono text-caption uppercase tracking-wider text-mist">
            Mais opções
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleCloseButtonClick}
            aria-label="Fechar mais opções"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-mist transition-colors hover:bg-ice/10 hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6 6l12 12M18 6 6 18"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* Cabeçalho de conta/perfil */}
        {user ? (
          <Link
            href="/configuracoes"
            onClick={handleLinkClick}
            className="mx-4 mb-4 flex min-h-11 items-center gap-3 border-b border-hairline pb-4 transition-colors hover:text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none"
          >
            <Avatar name={displayName(user)} src={user.avatar} size={40} />
            <div className="min-w-0">
              <p className="truncate font-display text-body-sm font-medium text-ice">
                {displayName(user)}
              </p>
              <p className="font-mono text-caption text-mist">Ver perfil</p>
            </div>
          </Link>
        ) : (
          <div className="mx-4 mb-4 flex gap-2 border-b border-hairline pb-4">
            <Link
              href="/entrar"
              onClick={handleLinkClick}
              className="btn-ghost flex-1"
            >
              Entrar
            </Link>
            <Link
              href="/cadastro"
              onClick={handleLinkClick}
              className="btn-ice flex-1"
            >
              Cadastrar
            </Link>
          </div>
        )}

        {/* Seções */}
        <div className="px-4 pb-6">
          {sections.map((section) => (
            <section key={section.id} className="mb-5">
              <h3 className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
                {section.title}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {section.links.map((link) => {
                  const isActive =
                    !link.external && isNavPathActive(pathname, link.href);
                  const className = `flex min-h-11 min-w-0 flex-col items-center justify-center gap-1.5 rounded-md border px-2 py-3 text-center transition-[border-color,background-color,color] duration-200 active:bg-ice/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none ${
                    isActive
                      ? "border-ice/40 bg-ice/5 text-ice"
                      : "border-hairline text-mist hover:border-ice/30 hover:bg-ice/5 hover:text-ice"
                  }`;
                  const label = (
                    <>
                      <NavGlyph icon={link.icon} active={isActive} />
                      <span className="text-label font-medium leading-tight [overflow-wrap:anywhere]">
                        {link.title}
                        {link.external && (
                          <span className="sr-only">
                            {" "}
                            (abre em uma nova aba)
                          </span>
                        )}
                      </span>
                    </>
                  );

                  if (link.external) {
                    return (
                      <a
                        key={`${section.id}-${link.href}-${link.title}`}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleLinkClick}
                        className={className}
                      >
                        {label}
                      </a>
                    );
                  }

                  return (
                    <Link
                      key={`${section.id}-${link.href}-${link.title}`}
                      href={link.href}
                      aria-current={isActive ? "page" : undefined}
                      onClick={handleLinkClick}
                      className={className}
                    >
                      {label}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
