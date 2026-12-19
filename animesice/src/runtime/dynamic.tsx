import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from "react";

export default function dynamic<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
  { loading }: { ssr: false; loading?: () => ReactNode },
) {
  const Component = lazy(async () => ({ default: await load() }));
  return function BrowserOnly(props: Props) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const fallback = loading?.() ?? null;
    return mounted ? (
      <Suspense fallback={fallback}><Component {...props} /></Suspense>
    ) : fallback;
  };
}
