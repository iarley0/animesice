import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const COVER_OR_PATH = /^(\/[^\s]*|https:\/\/[^\s]+)$/;

export class MangaImportCreateDto {
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  slug!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  synopsis?: string;

  @IsOptional()
  @IsString()
  @Matches(COVER_OR_PATH)
  @MaxLength(500)
  coverUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceLabel?: string;

  @IsString()
  @Matches(/^https:\/\/[^\s]*\{\{page\}\}[^\s]*$/)
  @MaxLength(1000)
  pageUrlTemplate!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  pageStart?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageCount!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(8)
  zeroPad?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pagesPerChapter?: number;

  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  chapterTitle?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/)
  language?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class MangaImportPatchDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  synopsis?: string;

  @IsOptional()
  @IsString()
  @Matches(COVER_OR_PATH)
  @MaxLength(500)
  coverUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceLabel?: string;

  @IsOptional()
  @IsString()
  @Matches(/^https:\/\/[^\s]*\{\{page\}\}[^\s]*$/)
  @MaxLength(1000)
  pageUrlTemplate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  pageStart?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(8)
  zeroPad?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pagesPerChapter?: number;

  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  chapterTitle?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class MangaImportAvailabilityDto {
  @IsBoolean() enabled!: boolean;
}
