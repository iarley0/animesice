import { pathToFileURL } from "node:url";
import { defineCosmetic, runCosmeticDefinition } from "../../../src/index.ts";
import { buildSeasonalTorii } from "./seasonal-torii.ts";

export const cosmetic = defineCosmetic({
  type: "BACK",
  collection: "torii-seasonal",
  slug: "torii-bloom",
  key: "BACK_TORII_BLOOM",
  name: "Torii Sakura",
  description:
    "Verso exclusivo de primavera com portão torii e pétalas de sakura.",
  rarity: "LEGENDARY",
  price: 0,
  tags: ["torii-seasonal", "back"],
  build(ctx) {
    return buildSeasonalTorii(ctx, {
      title: "Torii Sakura — Verso de Carta",
      description:
        "Portão torii em noite violeta com flores de sakura e pétalas ao vento.",
      sky: ["#160f2b", "#482448", "#121024"],
      trim: ["#ffc6df", "#9563bd"],
      glow: "#ff9fc9",
      signature:
        "M375 251 C320 219 330 166 375 140 C420 166 430 219 375 251 Z M401 268 C404 205 455 188 493 216 C494 269 454 307 401 268 Z M391 297 C448 271 485 309 470 355 C423 383 373 359 391 297 Z M359 297 C377 359 327 383 280 355 C265 309 302 271 359 297 Z M349 268 C296 307 256 269 257 216 C295 188 346 205 349 268 Z",
      flourish:
        "M115 820 Q215 770 300 820 T485 820 T670 820 M125 872 Q220 826 300 872 T485 872 T660 872 M240 675 Q270 620 312 604 M510 675 Q480 620 438 604",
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
