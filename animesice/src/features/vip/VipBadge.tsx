export function VipBadge({
  tier = "BASIC",
  size = "md",
  className = "",
}: {
  tier?: string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const label = tier && tier !== "BASIC" ? `VIP ${tier}` : "VIP";
  const padding =
    size === "sm"
      ? "px-2 py-0.5 text-[10px]"
      : "px-2.5 py-1 text-[11px]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-ice/50 bg-ice/15 font-mono uppercase tracking-wider text-ice shadow-[0_0_12px_rgba(125,211,252,0.18)] ${padding} ${className}`}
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
