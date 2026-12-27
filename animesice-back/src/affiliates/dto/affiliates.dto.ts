import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { AffiliatePlacement, AffiliateProvider } from '@prisma/client';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const emptyToNull = ({ value }: { value: unknown }) => {
  if (value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
  return value;
};

export class PublicAffiliateQueryDto {
  @IsOptional()
  @IsEnum(AffiliatePlacement)
  placement?: AffiliatePlacement;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(trimString)
  animeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Transform(trimString)
  animeSlug?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  limit?: number = 1;
}

export class AdminAffiliateListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(trimString)
  search?: string;

  @IsOptional()
  @IsEnum(AffiliateProvider)
  provider?: AffiliateProvider;

  @IsOptional()
  @IsEnum(AffiliatePlacement)
  placement?: AffiliatePlacement;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsIn(['createdAt', 'updatedAt', 'priority', 'clicks', 'title'])
  sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'clicks' | 'title' =
    'priority';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 20;
}

export class AffiliateStatsDto {
  total!: number;
  active!: number;
  inactive!: number;
  totalClicks!: number;
  byProvider!: Array<{
    provider: AffiliateProvider;
    count: number;
    clicks: number;
  }>;
}

export class CreateAffiliateOfferDto {
  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(120)
  animeId?: string | null;

  @IsEnum(AffiliateProvider)
  provider!: AffiliateProvider;

  @IsOptional()
  @IsEnum(AffiliatePlacement)
  placement?: AffiliatePlacement = AffiliatePlacement.BOTH;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Transform(trimString)
  title!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(320)
  subtitle?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(60)
  badge?: string | null;

  @IsString()
  @Transform(trimString)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'A URL da imagem deve usar HTTPS.' },
  )
  @MaxLength(1024)
  imageUrl!: string;

  @IsString()
  @Transform(trimString)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'A URL da oferta deve usar HTTPS.' },
  )
  @MaxLength(1024)
  affiliateUrl!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-100)
  @Max(1000)
  priority?: number = 0;

  @IsOptional()
  @IsBoolean()
  active?: boolean = true;
}

export class UpdateAffiliateOfferDto {
  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(120)
  animeId?: string | null;

  @IsOptional()
  @IsEnum(AffiliateProvider)
  provider?: AffiliateProvider;

  @IsOptional()
  @IsEnum(AffiliatePlacement)
  placement?: AffiliatePlacement;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Transform(trimString)
  title?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(320)
  subtitle?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(60)
  badge?: string | null;

  @IsOptional()
  @IsString()
  @Transform(trimString)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'A URL da imagem deve usar HTTPS.' },
  )
  @MaxLength(1024)
  imageUrl?: string;

  @IsOptional()
  @IsString()
  @Transform(trimString)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'A URL da oferta deve usar HTTPS.' },
  )
  @MaxLength(1024)
  affiliateUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-100)
  @Max(1000)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
