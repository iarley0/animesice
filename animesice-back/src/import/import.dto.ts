import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

export type ImportSource = 'mal' | 'anilist';
export type ImportDestination = 'favorites' | 'community-list';

export class ImportRequestDto {
  @IsIn(['mal', 'anilist'])
  source!: ImportSource;

  @IsIn(['favorites', 'community-list'])
  destination!: ImportDestination;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  listSlug?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{2,64}$/, {
    message: 'Nome de usuário inválido.',
  })
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5_000_000)
  xml?: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

export class ImportUploadDto {
  @IsIn(['mal', 'anilist'])
  source!: ImportSource;

  @IsIn(['favorites', 'community-list'])
  destination!: ImportDestination;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  listSlug?: string;
}
