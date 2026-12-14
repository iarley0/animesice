export interface VipNameStyleOption {
  key: "ice-glow" | "aurora" | "crimson-gold" | "sakura" | "prism";
  label: string;
  description: string;
  textClass: string;
}

export interface VipAvatarFrameOption {
  key: "crystal" | "gold-ring" | "neon-ice" | "eclipse";
  label: string;
  description: string;
  ringClass: string;
}

export const VIP_NAME_STYLE_OPTIONS: readonly VipNameStyleOption[] = [
  {
    key: "ice-glow",
    label: "Brilho Gelo",
    description: "Realce azul gelo com brilho suave.",
    textClass: "text-ice drop-shadow-[0_0_8px_rgba(125,211,252,0.45)]",
  },
  {
    key: "aurora",
    label: "Aurora",
    description: "Gradiente ciano, turquesa e esmeralda.",
    textClass:
      "bg-gradient-to-r from-cyan-300 via-teal-200 to-emerald-300 bg-clip-text text-transparent",
  },
  {
    key: "crimson-gold",
    label: "Ouro Carmesim",
    description: "Gradiente quente âmbar e coral.",
    textClass:
      "bg-gradient-to-r from-amber-300 via-orange-300 to-rose-400 bg-clip-text text-transparent",
  },
  {
    key: "sakura",
    label: "Sakura",
    description: "Gradiente rosa floral e lilás.",
    textClass:
      "bg-gradient-to-r from-pink-300 via-fuchsia-300 to-indigo-300 bg-clip-text text-transparent",
  },
  {
    key: "prism",
    label: "Prisma",
    description: "Gradiente prismático celeste e dourado.",
    textClass:
      "bg-gradient-to-r from-sky-300 via-violet-300 to-amber-200 bg-clip-text text-transparent",
  },
];

export const VIP_AVATAR_FRAME_OPTIONS: readonly VipAvatarFrameOption[] = [
  {
    key: "crystal",
    label: "Cristal",
    description: "Anel azul gelo translúcido.",
    ringClass: "ring-2 ring-ice shadow-[0_0_14px_rgba(125,211,252,0.5)]",
  },
  {
    key: "gold-ring",
    label: "Ouro",
    description: "Moldura dourada clássica.",
    ringClass: "ring-2 ring-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.45)]",
  },
  {
    key: "neon-ice",
    label: "Neon Gelo",
    description: "Contorno ciano luminoso.",
    ringClass: "ring-2 ring-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.65)]",
  },
  {
    key: "eclipse",
    label: "Eclipse",
    description: "Anel violeta profundo.",
    ringClass: "ring-2 ring-violet-400 shadow-[0_0_16px_rgba(167,139,250,0.55)]",
  },
];

const NAME_STYLE_MAP = new Map<string, string>(
  VIP_NAME_STYLE_OPTIONS.map((item) => [item.key, item.textClass]),
);

const AVATAR_FRAME_MAP = new Map<string, string>(
  VIP_AVATAR_FRAME_OPTIONS.map((item) => [item.key, item.ringClass]),
);

export function getVipEvolutionTier(months: number): {
  label: "Cristal" | "Safira" | "Aurora" | "Lendário";
  badgeClass: string;
} {
  if (months >= 12) {
    return {
      label: "Lendário",
      badgeClass:
        "border-amber-300/60 bg-amber-300/15 text-amber-200 shadow-[0_0_14px_rgba(252,211,77,0.28)]",
    };
  }
  if (months >= 6) {
    return {
      label: "Aurora",
      badgeClass:
        "border-emerald-300/60 bg-emerald-300/15 text-emerald-200 shadow-[0_0_14px_rgba(110,231,183,0.24)]",
    };
  }
  if (months >= 3) {
    return {
      label: "Safira",
      badgeClass:
        "border-indigo-300/60 bg-indigo-300/15 text-indigo-200 shadow-[0_0_12px_rgba(165,180,252,0.22)]",
    };
  }
  return {
    label: "Cristal",
    badgeClass:
      "border-ice/50 bg-ice/15 text-ice shadow-[0_0_12px_rgba(125,211,252,0.18)]",
  };
}

export function vipNameClass(
  style: string | null | undefined,
  isVip?: boolean,
): string {
  if (!isVip || !style) return "";
  return NAME_STYLE_MAP.get(style) ?? "";
}

export function vipFrameClass(
  frame: string | null | undefined,
  isVip?: boolean,
): string {
  if (!isVip || !frame) return "";
  return AVATAR_FRAME_MAP.get(frame) ?? "";
}
