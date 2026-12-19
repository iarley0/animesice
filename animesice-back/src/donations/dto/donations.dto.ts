import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
export class CreateDonationCheckoutDto {
  @Type(() => Number) @IsInt() amountCents!: number;
  @IsOptional() @IsString() message?: string;
  @IsOptional() @IsBoolean() anonymous?: boolean;
  @IsString() @MinLength(1) @MaxLength(128) idempotencyKey!: string;
}
export class UpdateDonationConfigDto {
  @IsOptional() @IsBoolean() modalEnabled?: boolean;
  @IsOptional() @IsInt() @Min(1) minAmountCents?: number;
  @IsOptional() @IsInt() @Min(1) maxAmountCents?: number;
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  suggestedAmountsCents?: number[];
  @IsOptional() @IsInt() featuredAmountCents?: number;
  @IsOptional() @IsInt() @Min(0) vipDays?: number;
  @IsOptional() @IsInt() @Min(0) modalDelayMs?: number;
  @IsOptional() @IsInt() @Min(0) modalCloseSeconds?: number;
  @IsOptional() @IsInt() @Min(0) snoozeMinutes?: number;
  @IsOptional() @IsInt() @Min(0) snoozeDailyLimit?: number;
}
export class ModerateDonationDto {
  @IsOptional() @IsBoolean() messageHidden?: boolean;
  @IsOptional() @IsBoolean() nameHidden?: boolean;
}
export class ListAdminDonationsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() search?: string;
}
