import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import { getListMosaicCovers, type MosaicSource } from "./logic";

/**
 * ListMosaic — capa em mosaico 4-slots para cards e cabeçalho de Listas.
 * Slots vazios usam gradiente noturno/gelo sutil para manter ritmo visual
 * mesmo quando a Lista tem 0, 1, 2 ou 3 itens.
 */
export function ListMosaic({
  list,
  layout = "row",
  priority = false,
}: {
  list: MosaicSource;
  layout?: "row" | "grid";
  priority?: boolean;
}) {
  const covers = getListMosaicCovers(list);
  const gridClass =
    layout === "grid"
      ? "mx-auto grid w-full max-w-56 grid-cols-2 gap-1 self-start overflow-hidden rounded"
      : "mb-3 grid grid-cols-4 gap-1 overflow-hidden rounded";

  return (
    <div className={gridClass} aria-hidden="true">
      {Array.from({ length: 4 }).map((_, i) => {
        const src = covers[i];
        return src ? (
          <div
            key={`cover-${i}`}
            className="aspect-[3/4] overflow-hidden bg-slate/40"
          >
            <AdaptiveImage
              width={144}
              height={216}
              src={src}
              alt=""
              className="h-full w-full object-cover"
              loading={priority ? "eager" : "lazy"}
            />
          </div>
        ) : (
          <div
            key={`empty-${i}`}
            className="relative flex aspect-[3/4] items-center justify-center overflow-hidden border border-ice/15 bg-gradient-to-br from-[#0e1a29] via-[#0b1320] to-[#08101a]"
          >
            <span
              className="h-5 w-5 rotate-45 border border-ice/25 bg-ice/[0.06]"
            />
          </div>
        );
      })}
    </div>
  );
}
