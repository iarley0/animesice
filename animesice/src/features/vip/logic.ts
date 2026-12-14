import type { User } from "@/lib/api";

const MS_PER_DAY = 86_400_000;

export function isUserPaidVip(
  user: Pick<User, "isVip" | "vipExpiresAt"> | null | undefined,
  now = Date.now(),
): boolean {
  if (typeof user?.vipExpiresAt === "string" && user.vipExpiresAt.length > 0) {
    return Date.parse(user.vipExpiresAt) > now;
  }
  return Boolean(user?.isVip);
}

export function isUserSupporterVipOnly(
  user: Pick<User, "isSupporterVip" | "supporterVipUntil"> | null | undefined,
  now = Date.now(),
): boolean {
  if (
    typeof user?.supporterVipUntil === "string" &&
    user.supporterVipUntil.length > 0
  ) {
    return Date.parse(user.supporterVipUntil) > now;
  }
  return Boolean(user?.isSupporterVip);
}

export function isUserAdFree(
  user:
    | Pick<
        User,
        "role" | "isVip" | "vipExpiresAt" | "isSupporterVip" | "supporterVipUntil" | "hasAdFree"
      >
    | null
    | undefined,
  now = Date.now(),
): boolean {
  if (!user) return false;
  if (user.role === "ADMIN" || user.role === "SUPERADMIN") return true;
  if (isUserPaidVip(user, now) || isUserSupporterVipOnly(user, now)) return true;
  // When no explicit timestamps were loaded, respect server-computed hasAdFree.
  if (!user.vipExpiresAt && !user.supporterVipUntil) {
    return Boolean(user.hasAdFree);
  }
  return false;
}

export function getRemainingVipDays(
  user: Pick<User, "isVip" | "vipExpiresAt" | "remainingVipDays"> | null | undefined,
  now = Date.now(),
): number {
  if (typeof user?.vipExpiresAt === "string" && user.vipExpiresAt.length > 0) {
    const ms = Date.parse(user.vipExpiresAt) - now;
    return Number.isFinite(ms) && ms > 0 ? Math.ceil(ms / MS_PER_DAY) : 0;
  }
  return isUserPaidVip(user, now) ? Math.max(0, user?.remainingVipDays ?? 0) : 0;
}

export function canStackVipPackage(
  user: Pick<User, "isVip" | "vipExpiresAt" | "remainingVipDays"> | null | undefined,
  durationDays: number,
  maxAccumulatedDays = 365,
  now = Date.now(),
): boolean {
  if (!Number.isFinite(durationDays) || durationDays <= 0) return false;
  const baseMs =
    typeof user?.vipExpiresAt === "string" &&
    user.vipExpiresAt.length > 0 &&
    Date.parse(user.vipExpiresAt) > now
      ? Date.parse(user.vipExpiresAt)
      : now;
  const maxMs = now + maxAccumulatedDays * MS_PER_DAY;
  return baseMs + durationDays * MS_PER_DAY <= maxMs;
}

const ADBLOCK_SUPPRESSED_EXACT = new Set([
  "/vip",
  "/doacoes",
  "/entrar",
  "/cadastro",
  "/login",
  "/register",
  "/recuperar-senha",
  "/redefinir-senha",
  "/verificar-email",
  "/configuracoes",
  "/settings",
]);

export function isAdblockRouteSuppressed(path: string): boolean {
  if (ADBLOCK_SUPPRESSED_EXACT.has(path)) return true;
  return path === "/admin" || path.startsWith("/admin/");
}

export function formatBrlCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}
