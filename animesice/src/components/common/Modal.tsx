"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export const FOCUSABLE = "input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

export function Modal({ open, onClose, title, children, footer, size = "default", canClose = true, hideDefaultFooter = false }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode; footer?: React.ReactNode; size?: "default" | "wide"; canClose?: boolean; hideDefaultFooter?: boolean }) {
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 140);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const getFocusableElements = useCallback(() => {
    if (!dialogRef.current) return [];
    return Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) =>
      element.tabIndex >= 0 &&
      !element.hasAttribute("disabled") &&
      !element.closest("[hidden], [inert], [aria-hidden='true']") &&
      element.getClientRects().length > 0,
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (canClose) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusableElements();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, getFocusableElements, canClose]);

  useEffect(() => {
    if (!open || !mounted) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    }, 20);
    return () => {
      window.clearTimeout(timer);
      previouslyFocused?.focus();
    };
  }, [open, mounted]);

  if (!open && !mounted) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center px-0 pt-8 sm:items-center sm:px-4 sm:py-6">
      <div
        className="absolute inset-0 bg-black/75"
        role="button"
        aria-label="Fechar"
        tabIndex={-1}
        onClick={() => { if (canClose) onClose(); }}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (canClose) onClose();
          }
        }}
      />
      <div role="dialog" aria-modal="true" aria-label={title ?? "Diálogo"} ref={dialogRef} style={{ maxWidth: size === "wide" ? "64rem" : undefined, animation: open ? "modalEnter 220ms cubic-bezier(0.23, 1, 0.32, 1) forwards" : "modalExit 140ms cubic-bezier(0.23, 1, 0.32, 1) forwards" }} className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md origin-center overflow-y-auto overscroll-contain border border-hairline bg-panel p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded sm:p-6">
        {title && <h3 className="font-display text-lg text-ice mb-3">{title}</h3>}
        <div>{children}</div>
        {!hideDefaultFooter && <div className="mt-4 flex justify-end gap-2">
          {footer ?? (
            <button onClick={onClose} className="btn-ghost">
              Fechar
            </button>
          )}
        </div>}
      </div>
      <style>{`@keyframes modalEnter { from { opacity: 0; transform: translateY(6px) scale(0.97) } to { opacity: 1; transform: translateY(0) scale(1) } } @keyframes modalExit { from { opacity: 1; transform: translateY(0) scale(1) } to { opacity: 0; transform: translateY(6px) scale(0.97) } } @media (prefers-reduced-motion: reduce) { [role="dialog"] { animation: none !important; } }`}</style>
    </div>
  );
}
