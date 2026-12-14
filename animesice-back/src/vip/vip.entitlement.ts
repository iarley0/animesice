export interface VipEntitlementInput {
  role?: string | null;
  vipTier?: string | null;
  vipExpiresAt?: Date | null;
  vipAccumulatedDays?: number | null;
  supporterVipUntil?: Date | null;
}

export interface VipEntitlement {
  isVip: boolean;
  isSupporterVip: boolean;
  hasAdFree: boolean;
  vipTier: string | null;
  vipExpiresAt: Date | null;
  vipMonths: number;
  remainingVipDays: number;
}

const MS_PER_DAY = 86_400_000;

export function computeVipEntitlement(
  user: VipEntitlementInput | null | undefined,
  now = Date.now(),
): VipEntitlement {
  const isPaidVip = Boolean(
    user?.vipExpiresAt && user.vipExpiresAt.getTime() > now,
  );
  const isSupporterVip = Boolean(
    user?.supporterVipUntil && user.supporterVipUntil.getTime() > now,
  );
  const isPrivilegedRole =
    user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';
  const remainingVipDays =
    isPaidVip && user?.vipExpiresAt
      ? Math.ceil((user.vipExpiresAt.getTime() - now) / MS_PER_DAY)
      : 0;

  return {
    isVip: isPaidVip,
    isSupporterVip,
    hasAdFree: isPaidVip || isSupporterVip || isPrivilegedRole,
    vipTier: isPaidVip ? (user?.vipTier ?? 'BASIC') : null,
    vipExpiresAt: user?.vipExpiresAt ?? null,
    vipMonths: Math.floor(Math.max(0, user?.vipAccumulatedDays ?? 0) / 30),
    remainingVipDays,
  };
}
