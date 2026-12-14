import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { VipOrderStatus } from '@prisma/client';
import { VIP_AVATAR_FRAMES, VIP_NAME_STYLES } from '../vip.entitlement';

export class CreateVipCheckoutDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  packageCode!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  idempotencyKey!: string;
}

export class UpdateVipConfigDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3650)
  maxAccumulatedDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(30)
  expiryReminderDays?: number;

  @IsOptional()
  @IsIn(['off', 'soft', 'hard'])
  adblockMode?: 'off' | 'soft' | 'hard';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  adblockCountdownSeconds?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  adblockSnoozeMinutes?: number;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(200)
  discordInviteUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  gachaDailyBonusPct?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  gachaWatchCrystalsPct?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  gachaExtraSpinsPerHour?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(0.5)
  gachaMarketTaxPct?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  animeRequestVoteWeight?: number;
}

export class UpdateVipCosmeticsDto {
  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null)
  @IsIn([...VIP_NAME_STYLES])
  vipNameStyle?: string | null;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null)
  @IsIn([...VIP_AVATAR_FRAMES])
  vipAvatarFrame?: string | null;
}

export class UpdateVipPackageDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  label?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(500_000)
  priceCents?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ListAdminVipOrdersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsIn(Object.values(VipOrderStatus))
  status?: VipOrderStatus;

  @IsOptional()
  @IsString()
  search?: string;
}

export class ListAdminVipSubscribersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsIn(['active', 'expired', 'all'])
  filter?: 'active' | 'expired' | 'all';

  @IsOptional()
  @IsString()
  search?: string;
}

export class AdminGrantVipDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  userIdentifier!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days!: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  tier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class AdminRevokeVipDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  userId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}
