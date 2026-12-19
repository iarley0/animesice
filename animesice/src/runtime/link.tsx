import type { ComponentProps } from "react";
import { prefetchPage, useRouter } from "./navigation";

type LinkProps = ComponentProps<"a"> & { href: string; prefetch?: boolean };

export default function Link({ prefetch, onClick, onMouseEnter, onFocus, ...props }: LinkProps) {
  const router = useRouter();
  return (
    <a
      {...props}
      data-rustjx-link=""
      onMouseEnter={event => {
        onMouseEnter?.(event);
        if (prefetch) prefetchPage(event.currentTarget);
      }}
      onFocus={event => {
        onFocus?.(event);
        if (prefetch) prefetchPage(event.currentTarget);
      }}
      onClick={event => {
        onClick?.(event);
        const link = event.currentTarget;
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.shiftKey || event.altKey || link.hasAttribute("download") ||
            link.relList.contains("external") || (link.target && link.target !== "_self") ||
            link.origin !== location.origin ||
            (link.hash && link.pathname + link.search === location.pathname + location.search)) return;
        event.preventDefault();
        router.push(link.href);
      }}
    />
  );
}
