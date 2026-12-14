"use client";

import type { ReactNode } from "react";

// No celular o script global de anúncios pode consumir o clique sintetizado
// pelo Enter. Navegue pelo fragmento no próprio evento de teclado.
export function SectionLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className={className}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        window.location.assign(href);
      }}
    >
      {children}
    </a>
  );
}
