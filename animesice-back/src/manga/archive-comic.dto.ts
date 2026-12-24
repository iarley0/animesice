import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ARCHIVE_IDENTIFIER_REGEX } from './archive-comic.utils';

export class ArchiveComicCreateDto {
  @IsString()
  @Matches(ARCHIVE_IDENTIFIER_REGEX, {
    message:
      'identifier deve conter apenas letras, números, ponto, hífen ou underscore',
  })
  @MaxLength(200)
  identifier!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title!: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  subtitle?: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  synopsis!: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  sourceLabel?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  enabled?: boolean;

  @ValidateIf((_, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  sort?: number;
}

export class ArchiveComicPatchDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  subtitle?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  synopsis?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  sourceLabel?: string;

  @ValidateIf((_, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  sort?: number;
}

export class ArchiveComicQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;
}
