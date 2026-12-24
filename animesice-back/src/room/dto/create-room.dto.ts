import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRoomDto {
  @ApiPropertyOptional({
    description: 'Se true, sala aparece no lobby público',
  })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional({
    description: 'Data/hora futura em ISO-8601 para sala agendada',
  })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiProperty({ description: 'Slug do anime' })
  @IsString()
  animeSlug!: string;

  @ApiProperty({ description: 'Número do episódio' })
  @IsInt()
  @Min(1)
  episodeNumber!: number;

  @ApiPropertyOptional({
    description: 'Limite de participantes (padrão: 20)',
    minimum: 2,
    maximum: 50,
  })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(50)
  maxParticipants?: number;

  @ApiPropertyOptional({
    description: 'Trava controles do player para convidados (padrão: true)',
  })
  @IsOptional()
  @IsBoolean()
  controlLocked?: boolean;

  @ApiPropertyOptional({
    description: 'Episódios iniciais para a fila persistida',
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  @Min(1, { each: true })
  initialQueue?: number[];

  @ApiPropertyOptional({
    description: 'Validade do link de convite em horas (1..168, padrão: 24)',
    minimum: 1,
    maximum: 168,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  inviteTtlHours?: number;
}
