import { mangaProgressPercent } from "./helpers";

/**
 * Barra de progresso de leitura de um capítulo (4px) — compartilhada pela
 * biblioteca e pelo ContinueReadingRail. Só renderiza com `pageCount`
 * válido (`mangaProgressPercent`): payloads antigos/visitante sem o campo
 * não ganham barra nem percentual inventado.
 */
export function MangaReadingProgress({
  page,
  pageCount,
  title,
  className = "",
}: {
  /** Página atual 1-based. */
  page: number;
  pageCount: number | null | undefined;
  title: string;
  className?: string;
}) {
  const percent = mangaProgressPercent(page, pageCount);
  if (percent === null) return null;
  return (
    <span
      role="progressbar"
      aria-label={`Progresso de leitura de ${title}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%`}
      className={`block h-1 w-full overflow-hidden bg-hairline ${className}`}
    >
      <span className="block h-full bg-ice" style={{ width: `${percent}%` }} />
      <span className="sr-only">{percent}%</span>
    </span>
  );
}
