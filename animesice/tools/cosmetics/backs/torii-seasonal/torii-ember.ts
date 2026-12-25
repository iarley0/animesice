import { pathToFileURL } from "node:url";
import { defineCosmetic, runCosmeticDefinition } from "../../../src/index.ts";
import { buildSeasonalTorii } from "./seasonal-torii.ts";

export const cosmetic = defineCosmetic({
  type: "BACK",
  collection: "torii-seasonal",
  slug: "torii-ember",
  key: "BACK_TORII_EMBER",
  name: "Torii Âmbar",
  description:
    "Verso exclusivo de outono com portão torii, folhas âmbar e luar.",
  rarity: "LEGENDARY",
  price: 0,
  tags: ["torii-seasonal", "back"],
  build(ctx) {
    return buildSeasonalTorii(ctx, {
      title: "Torii Âmbar — Verso de Carta",
      description:
        "Portão torii recortado por lua âmbar e ventos de folhas de outono.",
      sky: ["#100f20", "#3b2034", "#110d1c"],
      trim: ["#ffd17a", "#a94348"],
      glow: "#e99b54",
      signature:
        "M365 342 C260 303 260 205 340 151 C396 223 399 289 365 342 Z M385 342 C490 303 490 205 410 151 C354 223 351 289 385 342 Z",
      flourish:
        "M130 786 Q222 742 270 666 Q240 780 144 842 M620 786 Q528 742 480 666 Q510 780 606 842 M190 888 Q290 850 330 784 M560 888 Q460 850 420 784",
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
