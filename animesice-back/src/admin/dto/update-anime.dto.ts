import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { AnimeFormat, AnimeSeason, AudioType } from '@prisma/client';

export const ANIME_ALIAS_LOCALES = ['en', 'pt-BR', 'ja-Latn', 'ja'] as const;
export type AnimeAliasLocale = (typeof ANIME_ALIAS_LOCALES)[number];

export class AnimeAliasInputDto {
  @ApiProperty({ enum: ANIME_ALIAS_LOCALES })
  @IsIn(ANIME_ALIAS_LOCALES)
  locale!: AnimeAliasLocale;

  @ApiProperty({ description: 'Título alternativo localizado' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateAnimeDto {
  @ApiProperty()
  @IsString()
  slug!: string;

  @ApiProperty()
  @IsString()
  title!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  synopsis?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  coverImage?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  bannerImage?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  rating?: number;

  @ApiProperty({ required: false, default: 'LANCAMENTO' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiProperty({
    required: false,
    enum: AudioType,
    deprecated: true,
    description:
      'Obsoleto: mantido para compatibilidade. O áudio é detectado pelo título.',
  })
  @IsOptional()
  @IsEnum(AudioType)
  audio?: AudioType;

  @ApiProperty({ required: false, default: 'A14' })
  @IsOptional()
  @IsString()
  ageRating?: string;

  @ApiProperty({ required: false, enum: AnimeFormat, default: AnimeFormat.TV })
  @IsOptional()
  @IsEnum(AnimeFormat)
  format?: AnimeFormat;

  @ApiProperty({ required: false, description: 'Ano de lançamento (ex: 2024)' })
  @IsOptional()
  @IsInt()
  @Min(1900)
  year?: number;

  @ApiProperty({ required: false, enum: AnimeSeason })
  @IsOptional()
  @IsEnum(AnimeSeason)
  season?: AnimeSeason;

  @ApiProperty({ required: false, type: [String], description: 'Estúdios' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studios?: string[];

  @ApiProperty({ required: false, type: [String], description: 'Temas' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  themes?: string[];

  @ApiProperty({
    required: false,
    type: [String],
    description: 'Títulos alternativos',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  alternativeTitles?: string[];

  @ApiProperty({ required: false, description: 'Título em japonês' })
  @IsOptional()
  @IsString()
  japaneseTitle?: string;

  @ApiProperty({
    required: false,
    description: 'Material de origem (manga, light novel, etc)',
  })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiProperty({ required: false, description: 'Data de estreia' })
  @IsOptional()
  @IsDateString()
  releaseDate?: string;

  @ApiProperty({ required: false, description: 'Data de fim' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiProperty({ required: false, description: 'Número total de episódios' })
  @IsOptional()
  @IsInt()
  @Min(0)
  episodeCount?: number;

  @ApiProperty({
    required: false,
    default: true,
    description: 'Visível publicamente',
  })
  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @ApiProperty({
    required: false,
    description: 'Sinopse editorial própria (sobrescreve a sinopse automática)',
  })
  @IsOptional()
  @IsString()
  editorialSynopsis?: string;

  @ApiProperty({
    required: false,
    description:
      'Texto customizado para "Onde assistir" (default: Assista no AnimesIce)',
  })
  @IsOptional()
  @IsString()
  editorialWhereToWatch?: string;

  @ApiProperty({
    required: false,
    description: 'Informação editorial sobre dublagem',
  })
  @IsOptional()
  @IsString()
  editorialDubbingInfo?: string;

  @ApiProperty({
    required: false,
    description: 'Informação editorial sobre temporadas',
  })
  @IsOptional()
  @IsString()
  editorialSeasonsInfo?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  genreSlugs?: string[];

  @ApiProperty({ required: false, description: 'ID do AniList' })
  @IsOptional()
  @IsInt()
  anilistId?: number;

  @ApiProperty({
    required: false,
    type: [AnimeAliasInputDto],
    description: 'Aliases localizados (en e pt-BR manual)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnimeAliasInputDto)
  aliases?: AnimeAliasInputDto[];
}

export class UpdateAnimeDto extends PartialType(CreateAnimeDto) {}
