import { IsOptional, IsString, Length, Matches } from 'class-validator';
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
  @Matches(/^\s*\S.*\S\s*$|^\s*\S{2}\s*$/, {
    message: 'Escolha um apelido com pelo menos 2 caracteres.',
  })
  nickname!: string;

  @ApiPropertyOptional({ description: 'Token de convite para salas privadas' })
  @IsOptional()
  @IsString()
  inviteToken?: string;
}
