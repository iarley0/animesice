import { pathToFileURL } from "node:url";
import { defineCosmetic, runCosmeticDefinition } from "../../../src/index.ts";
import { buildSeasonalTorii } from "./seasonal-torii.ts";

export const cosmetic = defineCosmetic({
  type: "BACK",
  collection: "torii-seasonal",
  slug: "torii-solar",
  key: "BACK_TORII_SOLAR",
  name: "Torii Solar",
  description:
    "Verso exclusivo de verão com portão torii, sol carmesim e ondas douradas.",
  rarity: "LEGENDARY",
  price: 0,
  tags: ["torii-seasonal", "back"],
  build(ctx) {
    return buildSeasonalTorii(ctx, {
      title: "Torii Solar — Verso de Carta",
      description:
        "Portão torii diante de um sol vermelho, com ondas douradas de verão.",
      sky: ["#071629", "#123c58", "#080f23"],
      trim: ["#f7be68", "#b95646"],
      glow: "#ff795d",
      signature: "M375 145 A112 112 0 1 0 375 369 A112 112 0 1 0 375 145 Z",
      flourish:
        "M92 822 Q190 780 286 822 T480 822 T674 822 M92 858 Q190 816 286 858 T480 858 T674 858 M92 894 Q190 852 286 894 T480 894 T674 894",
    });
  },
});

export default cosmetic;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const res = await runCosmeticDefinition(cosmetic);
  console.log(
    `Built ${res.svgPath} (${(res.optimizedBytes / 1024).toFixed(1)} KB)`,
  );
}
