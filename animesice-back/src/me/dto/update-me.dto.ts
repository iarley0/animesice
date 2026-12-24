import {
  IsString,
  IsOptional,
  MaxLength,
  Matches,
  ValidateIf,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Transform } from 'class-transformer';

@ValidatorConstraint({ name: 'isIanaTimezone', async: false })
export class IsIanaTimezoneConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string' || value.trim().length === 0) return false;
    try {
      Intl.DateTimeFormat(undefined, { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }

  defaultMessage(): string {
    return 'Fuso horário inválido. Informe um identificador IANA válido (ex.: America/Sao_Paulo).';
  }
}

export class UpdateMeDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(64)
  @Validate(IsIanaTimezoneConstraint)
  timezone?: string;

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
