import { getVipEvolutionTier } from "./cosmetics";

export function VipBadge({
  tier = "BASIC",
  months,
  size = "md",
  className = "",
}: {
  tier?: string | null;
  months?: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const evolution = getVipEvolutionTier(Math.max(0, months ?? 0));
  const label =
    size === "sm"
      ? "VIP"
      : months !== undefined
        ? `VIP ${evolution.label}`
        : tier && tier !== "BASIC"
          ? `VIP ${tier}`
          : "VIP";

  const padding =
    size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]";

  return (
    <span
      title={months !== undefined ? `VIP ${evolution.label} (${months}m)` : "AnimeSice VIP"}
      className={`inline-flex items-center gap-1.5 rounded-full border font-mono uppercase tracking-wider ${evolution.badgeClass} ${padding} ${className}`}
    >
      <svg
        width={size === "sm" ? 11 : 13}
        height={size === "sm" ? 11 : 13}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M5 18h14v2H5v-2Zm-.5-3L2.5 6l5.5 4 4-6 4 6 5.5-4-2 9h-15Z" />
      </svg>
      {label}
    </span>
  );
}
