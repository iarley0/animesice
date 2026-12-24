import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateScheduleDto {
  @ApiPropertyOptional({ description: 'Nova data/hora futura (ISO-8601)' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({ description: 'Alterar visibilidade pública' })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional({
    description: 'Inicia imediatamente a sala agendada (SCHEDULED -> LIVE)',
  })
  @IsOptional()
  @IsBoolean()
  startNow?: boolean;
}

export class CreateInviteDto {
  @ApiPropertyOptional({
    description: 'Validade do convite em horas (1..168, padrão: 24)',
    minimum: 1,
    maximum: 168,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  ttlHours?: number;
}

export class UpdateVisibilityDto {
  @ApiProperty({ description: 'true = pública, false = somente convite' })
  @IsBoolean()
  isPublic!: boolean;
}

export class ToggleRoomLockDto {
  @ApiProperty({ description: 'true = travar controles para não-hosts' })
  @IsBoolean()
  locked!: boolean;
}

export class TransferHostDto {
  @ApiProperty({ description: 'ID do usuário que receberá o host' })
  @IsString()
  targetUserId!: string;
}

export class AddQueueItemDto {
  @ApiPropertyOptional({
    description: 'Slug do anime (padrão: mesmo anime da sala)',
  })
  @IsOptional()
  @IsString()
  animeSlug?: string;

  @ApiProperty({ description: 'Número do episódio' })
  @IsInt()
  @Min(1)
  episodeNumber!: number;
}

export class ReorderQueueDto {
  @ApiProperty({
    description: 'IDs dos itens da fila na nova ordem desejada',
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  orderedIds!: string[];
}

export class AdvanceQueueDto {
  @ApiPropertyOptional({
    description:
      'true = marca item atual como SKIPPED; false/omitido = WATCHED',
  })
  @IsOptional()
  @IsBoolean()
  skipped?: boolean;
}

export class SaveRoomProgressDto {
  @ApiProperty({ description: 'Episódio atual do usuário na sala' })
  @IsInt()
  @Min(1)
  episodeNumber!: number;

  @ApiProperty({ description: 'Timestamp salvo em segundos' })
  @IsInt()
  @Min(0)
  progressSec!: number;
}
