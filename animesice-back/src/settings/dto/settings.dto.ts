import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNotEmpty,
  ValidateIf,
  IsUrl,
  IsInt,
  Min,
  Max,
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
    description: 'Ativa pre-roll VAST da ExoClick (desktop/geral)',
  })
  @IsOptional()
  @IsBoolean()
  exoclickPrerollEnabled?: boolean;

  @ApiProperty({
    required: false,
    description: 'Ativa pre-roll VAST da ExoClick no mobile',
  })
  @IsOptional()
  @IsBoolean()
  exoclickPrerollMobileEnabled?: boolean;

  @ApiProperty({
    required: false,
    description: 'URL HTTPS da tag VAST de pre-roll da ExoClick',
  })
  @IsOptional()
  @IsString()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  exoclickPrerollVastUrl?: string;

  @ApiProperty({
    required: false,
    description: 'Segundos até liberar o botão de pular no pre-roll (0-60)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  exoclickPrerollSkipAfterSec?: number;

  @ApiProperty({
    required: false,
    description: 'Timeout da requisição VAST em ms (500-15000)',
  })
  @IsOptional()
  @IsInt()
  @Min(500)
  @Max(15000)
  exoclickPrerollTimeoutMs?: number;

  @ApiProperty({
    required: false,
    description: 'Cooldown entre pre-rolls em minutos (0-1440)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  exoclickPrerollCooldownMin?: number;

  @ApiProperty({
    required: false,
    description: 'Ativa popunder da ExoClick no desktop',
  })
  @IsOptional()
  @IsBoolean()
  exoclickPopunderDesktopEnabled?: boolean;

  @ApiProperty({
    required: false,
    description: 'Ativa monetização Monetag de forma independente',
  })
  @IsOptional()
  @IsBoolean()
  monetagEnabled?: boolean;
}
