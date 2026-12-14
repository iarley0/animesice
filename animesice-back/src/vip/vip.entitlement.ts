export const VIP_NAME_STYLES = [
  'ice-glow',
  'aurora',
  'crimson-gold',
  'sakura',
  'prism',
] as const;

export const VIP_AVATAR_FRAMES = [
  'crystal',
  'gold-ring',
  'neon-ice',
  'eclipse',
] as const;

export type VipNameStyle = (typeof VIP_NAME_STYLES)[number];
export type VipAvatarFrame = (typeof VIP_AVATAR_FRAMES)[number];

export function isValidVipNameStyle(value: unknown): value is VipNameStyle {
  return (
    typeof value === 'string' &&
    (VIP_NAME_STYLES as readonly string[]).includes(value)
  );
}

export function isValidVipAvatarFrame(value: unknown): value is VipAvatarFrame {
  return (
    typeof value === 'string' &&
    (VIP_AVATAR_FRAMES as readonly string[]).includes(value)
  );
}

export const PUBLIC_VIP_USER_SELECT = {
  vipTier: true,
  vipExpiresAt: true,
  vipAccumulatedDays: true,
  vipNameStyle: true,
  vipAvatarFrame: true,
} as const;

export interface VipEntitlementInput {
  role?: string | null;
  vipTier?: string | null;
  vipExpiresAt?: Date | null;
  vipAccumulatedDays?: number | null;
  supporterVipUntil?: Date | null;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

export interface VipEntitlement {
  isVip: boolean;
  isSupporterVip: boolean;
  hasAdFree: boolean;
  vipTier: string | null;
  vipExpiresAt: Date | null;
  vipMonths: number;
  remainingVipDays: number;
  vipNameStyle: VipNameStyle | null;
  vipAvatarFrame: VipAvatarFrame | null;
}

export interface PublicVipFields {
  isVip: boolean;
  vipTier: string | null;
  vipMonths: number;
  vipNameStyle: VipNameStyle | null;
  vipAvatarFrame: VipAvatarFrame | null;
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
    vipNameStyle:
      isPaidVip && isValidVipNameStyle(user?.vipNameStyle)
        ? user.vipNameStyle
        : null,
    vipAvatarFrame:
      isPaidVip && isValidVipAvatarFrame(user?.vipAvatarFrame)
        ? user.vipAvatarFrame
        : null,
  };
}

export function serializePublicVipFields(
  user: VipEntitlementInput | null | undefined,
  now = Date.now(),
): PublicVipFields {
  const entitlement = computeVipEntitlement(user, now);
  return {
    isVip: entitlement.isVip,
    vipTier: entitlement.vipTier,
    vipMonths: entitlement.vipMonths,
    vipNameStyle: entitlement.vipNameStyle,
    vipAvatarFrame: entitlement.vipAvatarFrame,
  };
}

export function getVipEvolutionTier(
  months: number,
): 'Cristal' | 'Safira' | 'Aurora' | 'Lendário' {
  if (months >= 12) return 'Lendário';
  if (months >= 6) return 'Aurora';
  if (months >= 3) return 'Safira';
  return 'Cristal';
}

export interface VipPerksConfig {
  gachaDailyBonusPct: number;
  gachaWatchCrystalsPct: number;
  gachaExtraSpinsPerHour: number;
  gachaMarketTaxPct: number;
  animeRequestVoteWeight: number;
}

export const VIP_PERKS_DEFAULTS: VipPerksConfig = {
  gachaDailyBonusPct: 25,
  gachaWatchCrystalsPct: 25,
  gachaExtraSpinsPerHour: 1,
  gachaMarketTaxPct: 0.05,
  animeRequestVoteWeight: 2,
};

interface SettingLookupClient {
  siteSetting?: {
    findUnique?: (args: {
      where: { key: string };
    }) => Promise<{ value: string | null } | null>;
  };
}

interface UserVipLookupClient {
  user?: {
    findUnique?: (args: {
      where: { id: string };
      select: { vipExpiresAt: true };
    }) => Promise<{ vipExpiresAt?: Date | null } | null>;
  };
}

export async function readVipPerksConfig(
  reader: SettingLookupClient | null | undefined,
): Promise<VipPerksConfig> {
  try {
    const row = await reader?.siteSetting?.findUnique?.({
      where: { key: 'vip.config' },
    });
    if (!row?.value) return { ...VIP_PERKS_DEFAULTS };
    const parsed = JSON.parse(row.value) as Partial<VipPerksConfig>;
    return {
      gachaDailyBonusPct:
        typeof parsed.gachaDailyBonusPct === 'number' &&
        Number.isFinite(parsed.gachaDailyBonusPct) &&
        parsed.gachaDailyBonusPct >= 0
          ? parsed.gachaDailyBonusPct
          : VIP_PERKS_DEFAULTS.gachaDailyBonusPct,
      gachaWatchCrystalsPct:
        typeof parsed.gachaWatchCrystalsPct === 'number' &&
        Number.isFinite(parsed.gachaWatchCrystalsPct) &&
        parsed.gachaWatchCrystalsPct >= 0
          ? parsed.gachaWatchCrystalsPct
          : VIP_PERKS_DEFAULTS.gachaWatchCrystalsPct,
      gachaExtraSpinsPerHour:
        typeof parsed.gachaExtraSpinsPerHour === 'number' &&
        Number.isSafeInteger(parsed.gachaExtraSpinsPerHour) &&
        parsed.gachaExtraSpinsPerHour >= 0
          ? parsed.gachaExtraSpinsPerHour
          : VIP_PERKS_DEFAULTS.gachaExtraSpinsPerHour,
      gachaMarketTaxPct:
        typeof parsed.gachaMarketTaxPct === 'number' &&
        Number.isFinite(parsed.gachaMarketTaxPct) &&
        parsed.gachaMarketTaxPct >= 0 &&
        parsed.gachaMarketTaxPct <= 1
          ? parsed.gachaMarketTaxPct
          : VIP_PERKS_DEFAULTS.gachaMarketTaxPct,
      animeRequestVoteWeight:
        typeof parsed.animeRequestVoteWeight === 'number' &&
        Number.isSafeInteger(parsed.animeRequestVoteWeight) &&
        parsed.animeRequestVoteWeight >= 1
          ? parsed.animeRequestVoteWeight
          : VIP_PERKS_DEFAULTS.animeRequestVoteWeight,
    };
  } catch {
    return { ...VIP_PERKS_DEFAULTS };
  }
}

export async function isUserPaidVipActive(
  reader: UserVipLookupClient | null | undefined,
  userId: string,
  now = Date.now(),
): Promise<boolean> {
  if (!userId) return false;
  try {
    const row = await reader?.user?.findUnique?.({
      where: { id: userId },
      select: { vipExpiresAt: true },
    });
    return Boolean(row?.vipExpiresAt && row.vipExpiresAt.getTime() > now);
  } catch {
    return false;
  }
}
