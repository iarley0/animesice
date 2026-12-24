import {
  IsString,
  IsOptional,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class UpdateMeDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]{3,20}$/, {
    message:
      'Apelido deve ter entre 3 e 20 caracteres e usar apenas letras minúsculas, números, _ ou -.',
  })
  userName?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === null || value === undefined) return value;
    if (typeof value !== 'string') return value;
    const cleaned = value.trim().replace(/^@+/, '').toLowerCase();
    return cleaned === '' ? null : cleaned;
  })
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsString()
  @Matches(/^[a-z0-9._]{2,32}(#\d{4})?$/, {
    message:
      'Discord username inválido. Use 2–32 caracteres (letras, números, . ou _) ou nome#1234.',
  })
  discordUsername?: string | null;
}
