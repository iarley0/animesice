import { IsOptional, IsString, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class JoinRoomDto {
  @ApiProperty({ description: 'Slug da sala' })
  @IsString()
  slug!: string;
}

export class JoinRoomGuestDto {
  @ApiProperty({
    description: 'Apelido temporário do convidado',
    minLength: 2,
    maxLength: 24,
  })
  @IsString()
  @Length(2, 24)
  nickname!: string;

  @ApiPropertyOptional({ description: 'Token de convite para salas privadas' })
  @IsOptional()
  @IsString()
  inviteToken?: string;
}
