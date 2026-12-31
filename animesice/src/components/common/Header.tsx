"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "@/runtime/navigation";
import { Wordmark } from "@/components/common/Wordmark";
import { AuthButtons } from "@/components/common/AuthButtons";
import { NotificationBell } from "@/components/common/NotificationBell";
import { SupportLink } from "@/components/common/SupportLink";
import { HeaderSearch } from "@/components/common/HeaderSearch";
import { isEditableTarget } from "@/lib/search-history";

/**
 * Cabeçalho da prateleira: wordmark à esquerda, busca ao centro,
 * auth à direita. Retrátil ao rolar a página: fixa no topo da tela,
 * recolhe ao rolar para baixo e reaparece ao rolar para cima.
 */
export function Header() {
  const pathname = usePathname();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const lastScrollY = useRef(0);
  const headerRef = useRef<HTMLElement | null>(null);
  const desktopSearchRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchRef = useRef<HTMLInputElement | null>(null);

  // Garante que o header esteja visível ao trocar de rota
  useEffect(() => {
    setIsVisible(true);
    setIsScrolled(false);
    setMobileSearchOpen(false);
    lastScrollY.current = 0;
  }, [pathname]);

  // Controle de scroll retrátil
  useEffect(() => {
    lastScrollY.current = typeof window !== "undefined" ? Math.max(0, window.scrollY) : 0;

    let rafId: number | null = null;

    function handleScroll() {
      if (rafId !== null) return;

      rafId = window.requestAnimationFrame(() => {
        rafId = null;

        const currentScrollY = window.scrollY;
        const maxScrollY = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );

        // Limita o valor entre 0 e maxScrollY para evitar falsos positivos
        // pelo efeito de elástico (rubber-banding) no iOS Safari.
        const clampedScrollY = Math.min(
          Math.max(0, currentScrollY),
          maxScrollY > 0 ? maxScrollY : currentScrollY,
        );

        setIsScrolled(clampedScrollY > 10);

        // Se a busca mobile estiver aberta ou o foco estiver dentro do header,
        // ele deve permanecer visível para acessibilidade.
        const hasFocus = headerRef.current?.contains(document.activeElement);
        if (mobileSearchOpen || hasFocus) {
          setIsVisible(true);
          lastScrollY.current = clampedScrollY;
          return;
        }

        // Próximo ao topo da página, sempre mantém o header visível
        if (clampedScrollY <= 60) {
          setIsVisible(true);
          lastScrollY.current = clampedScrollY;
          return;
        }

        const delta = clampedScrollY - lastScrollY.current;

        // Tolerância de 8px para evitar oscilações em micro-scrolls
        if (Math.abs(delta) >= 8) {
          if (delta > 0) {
            // Rolando para baixo: recolhe
            setIsVisible(false);
          } else {
            // Rolando para cima: exibe
            setIsVisible(true);
          }
          lastScrollY.current = clampedScrollY;
        }
      });
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [mobileSearchOpen]);

  // Atalhos globais de busca (Ctrl+K / Cmd+K e "/") e Escape para fechar busca mobile
  useEffect(() => {
    function focusSearch() {
      setIsVisible(true);
      const isMobile = window.matchMedia("(max-width: 639px)").matches;
      if (isMobile) {
        if (mobileSearchOpen) {
          mobileSearchRef.current?.focus();
        } else {
          setMobileSearchOpen(true);
        }
        return;
      }
      desktopSearchRef.current?.focus();
    }

    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusSearch();
        return;
      }

      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isEditableTarget(e.target)
      ) {
        e.preventDefault();
        focusSearch();
        return;
      }

      if (e.key === "Escape" && !e.defaultPrevented) {
        setMobileSearchOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileSearchOpen]);

  return (
    <header
      ref={headerRef}
      onFocus={() => setIsVisible(true)}
      className={`sticky top-0 z-50 w-full border-b border-hairline bg-ink/95 backdrop-blur transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none ${
        isVisible ? "translate-y-0" : "-translate-y-full"
      } ${isScrolled ? "shadow-md shadow-black/40" : ""}`}
    >
      <div className="mx-auto flex max-w-shelf items-center justify-between gap-1 px-4 py-3 sm:gap-4">
        <Wordmark href="/inicio" className="text-xl" />

        {/* Desktop search */}
        <HeaderSearch
          id="header-search"
          inputRef={desktopSearchRef}
          showShortcutHint
          placeholder="Buscar título..."
          className="hidden min-w-0 flex-1 max-w-md sm:block"
        />

        <div className="flex items-center gap-1 sm:gap-3">
          {/* Mobile search toggle */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
            className="btn-icon border-transparent bg-transparent text-mist sm:hidden"
            aria-label="Buscar"
            aria-expanded={mobileSearchOpen}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.5" />
              <path d="M14 14l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
          {/* LivePix: só desktop no header — no mobile fica no footer */}
          <div className="hidden lg:block">
            <SupportLink variant="header" />
          </div>
          <NotificationBell />
          {/* Auth some da linha no mobile: fica no menu do SiteNav / tab bar */}
          <div className="hidden md:contents">
            <AuthButtons />
          </div>
        </div>
      </div>

      {/* Mobile search drawer */}
      {mobileSearchOpen && (
        <>
          {/* Backdrop */}
          <button
            type="button"
            className="fixed inset-0 z-[89] h-full w-full bg-black/40 opacity-50 transition-opacity duration-200"
            aria-label="Fechar busca"
            tabIndex={-1}
            onClick={() => setMobileSearchOpen(false)}
          />
          <div className="relative z-[90] border-t border-hairline bg-ink px-4 py-3 sm:hidden">
            <HeaderSearch
              id="header-search-mobile"
              inputRef={mobileSearchRef}
              autoFocus
              placeholder="Buscar título..."
              onNavigate={() => setMobileSearchOpen(false)}
            />
          </div>
        </>
      )}
    </header>
  );
}
