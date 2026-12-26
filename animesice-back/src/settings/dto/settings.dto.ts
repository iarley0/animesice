import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNotEmpty,
  ValidateIf,
  IsInt,
  Min,
  Max,
  Matches,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { NotificationType, NotificationChannel } from '@prisma/client';

export class ConfirmEmailChangeDto {
  @ApiProperty({ example: 'abc123token' })
  @IsString()
  @IsNotEmpty()
  token!: string;
}

export class UpdatePrivacyDto {
  @ApiProperty({ required: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  profilePublic?: boolean;

  @ApiProperty({ required: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  showActivity?: boolean;

  @ApiProperty({ required: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  showFavorites?: boolean;

  @ApiProperty({ required: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  showRatings?: boolean;

  @ApiProperty({ required: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  showGacha?: boolean;

  @ApiProperty({ required: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  showDiscord?: boolean;
}

export class UpdateNotificationPrefDto {
  @ApiProperty({ enum: NotificationType })
  @IsString()
  typeId!: NotificationType;

  @ApiProperty({ enum: NotificationChannel })
  @IsString()
  channel!: NotificationChannel;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}

export class UpdateSiteSettingsDto {
  @ApiProperty({ required: false, description: 'Nome do site' })
  @IsOptional()
  @IsString()
  siteName?: string;

  @ApiProperty({ required: false, description: 'Descrição do site' })
  @IsOptional()
  @IsString()
  siteDescription?: string;

  @ApiProperty({ required: false, description: 'Registro aberto ou fechado' })
  @IsOptional()
  @IsBoolean()
  registrationOpen?: boolean;

  @ApiProperty({ required: false, description: 'Manutenção ativa' })
  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @ApiProperty({
    required: false,
    description: 'Zona do Monetag (apenas dígitos)',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/^\d{1,16}$/, {
    message: 'monetagZone deve conter apenas dígitos (1 a 16).',
  })
  monetagZone?: string;

  @ApiProperty({
    required: false,
    description: 'Cooldown do Monetag em segundos (0-3600)',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsInt()
  @Min(0)
  @Max(3600)
  monetagCooldownSeconds?: number;

  @ApiProperty({
    required: false,
    description: 'Atraso inicial do Monetag em ms (0-10000)',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsInt()
  @Min(0)
  @Max(10000)
  monetagDelayMs?: number;

  @ApiProperty({
    required: false,
    description: 'Habilitar Monetag em modo PWA/standalone',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Object)
  @IsBoolean()
  monetagEnabledInStandalone?: boolean;
}
