import {
  chamferedRectPath,
  defineLinearGradient,
  fourPointStar,
  type CosmeticBuildContext,
} from "../../../src/index.ts";

type SeasonalDesign = {
  title: string;
  description: string;
  sky: [string, string, string];
  trim: [string, string];
  glow: string;
  signature: string;
  flourish: string;
};

export function buildSeasonalTorii(
  ctx: CosmeticBuildContext,
  design: SeasonalDesign,
) {
  const canvas = ctx.createCanvas({
    title: design.title,
    desc: design.description,
  });
  const sky = defineLinearGradient(
    canvas,
    "seasonal-sky",
    [
      { offset: 0, color: design.sky[0] },
      { offset: 0.54, color: design.sky[1] },
      { offset: 1, color: design.sky[2] },
    ],
    155,
  );
  const trim = defineLinearGradient(
    canvas,
    "seasonal-trim",
    [
      { offset: 0, color: design.trim[0] },
      { offset: 0.5, color: design.glow },
      { offset: 1, color: design.trim[1] },
    ],
    35,
  );
  canvas.addBackPlate(sky);

  canvas
    .layer("seasonal-halo")
    .circle(270)
    .center(375, 290)
    .fill(design.glow)
    .opacity(0.18);
  canvas.addPath(canvas.layer("signature"), design.signature, {
    fill: design.glow,
    opacity: 0.92,
  });
  canvas.addPath(
    canvas.layer("gate-shadow"),
    "M105 290 Q375 235 645 290 L620 340 Q375 300 130 340 Z M175 358 L575 358 L560 400 L190 400 Z M185 335 L235 335 L258 760 L200 760 Z M515 335 L565 335 L550 760 L492 760 Z M166 748 L584 748 L610 790 L140 790 Z",
    {
      fill: "#07111f",
      stroke: trim,
      strokeWidth: 7,
      strokeLinejoin: "round",
    },
  );
  canvas.addPath(
    canvas.layer("gate-inlay"),
    "M120 288 Q375 242 630 288 M190 366 L560 366 M211 420 L229 720 M521 420 L539 720",
    {
      stroke: trim,
      strokeWidth: 4,
      strokeLinecap: "round",
    },
  );
  canvas.addPath(canvas.layer("flourish"), design.flourish, {
    fill: "none",
    stroke: trim,
    strokeWidth: 7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    opacity: 0.86,
  });
  canvas.addPath(
    canvas.layer("frame"),
    chamferedRectPath(26, 26, 698, 948, 25),
    {
      fill: "none",
      stroke: trim,
      strokeWidth: 3,
      opacity: 0.85,
    },
  );
  for (const [x, y, size] of [
    [96, 135, 19],
    [654, 135, 19],
    [96, 865, 15],
    [654, 865, 15],
  ] as const) {
    canvas.addPath(
      canvas.layer("star-pins"),
      fourPointStar(x, y, size, size * 0.3),
      {
        fill: design.glow,
        opacity: 0.9,
      },
    );
  }
  return canvas;
}
