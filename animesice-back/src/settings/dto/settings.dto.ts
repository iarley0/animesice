import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNotEmpty,
  ValidateIf,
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
}
