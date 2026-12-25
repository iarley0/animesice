import { pathToFileURL } from "node:url";
import { defineCosmetic, runCosmeticDefinition } from "../../../src/index.ts";
import { buildSeasonalTorii } from "./seasonal-torii.ts";

export const cosmetic = defineCosmetic({
  type: "BACK",
  collection: "torii-seasonal",
  slug: "torii-frost",
  key: "BACK_TORII_FROST",
  name: "Torii Neve",
  description:
    "Verso exclusivo de inverno com portão torii de gelo e céu estrelado.",
  rarity: "LEGENDARY",
  price: 0,
  tags: ["torii-seasonal", "back"],
  build(ctx) {
    return buildSeasonalTorii(ctx, {
      title: "Torii Neve — Verso de Carta",
      description:
        "Portão torii de inverno sob um cristal de neve azul e prata.",
      sky: ["#031522", "#103952", "#061426"],
      trim: ["#d8f8ff", "#4b9bb5"],
      glow: "#8de9ff",
      signature:
        "M375 125 L400 196 L471 170 L445 241 L516 266 L445 291 L471 362 L400 336 L375 407 L350 336 L279 362 L305 291 L234 266 L305 241 L279 170 L350 196 Z",
      flourish:
        "M145 842 L235 752 L325 842 L415 752 L505 842 L595 752 M145 884 L235 794 L325 884 L415 794 L505 884 L595 794",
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
