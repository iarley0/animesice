import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  MinLength,
  Max,
  MaxLength,
  Matches,
  ValidateIf,
  ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { MangaStatus } from '@prisma/client';

export class MangaAdminDto {
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  slug!: string;
  @IsString() @Matches(/\S/) @MaxLength(200) title!: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  alternativeTitles?: string[];
  @IsString() @MaxLength(10000) synopsis!: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(200)
  author?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(200)
  artist?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  genres?: string[];
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @MaxLength(35, { each: true })
  @Matches(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/, { each: true })
  languages?: string[];
  @IsEnum(MangaStatus) status!: MangaStatus;
  @IsString() @Matches(/\S/) @MaxLength(2000) credits!: string;
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  sourceUrl!: string;
  @IsString() @Matches(/\S/) @MaxLength(500) license!: string;
}
export class MangaPatchDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @MaxLength(35, { each: true })
  @Matches(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/, { each: true })
  languages?: string[];
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  alternativeTitles?: string[];
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(10000)
  synopsis?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(200)
  author?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(200)
  artist?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  genres?: string[];
  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(MangaStatus)
  status?: MangaStatus;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  credits?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  sourceUrl?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  license?: string;
}
export class AvailabilityDto {
  @IsBoolean() enabled!: boolean;
}
export class EntryPatchDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() favorite?: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() following?: boolean;
}
export class ProgressDto {
  @IsString() @MinLength(1) chapterId!: string;
  @Type(() => Number) @IsInt() @Min(1) page!: number;
}
export class ChapterImportDto {
  @Type(() => Number) @IsNumber() @Min(0) number!: number;
  @IsString() @Matches(/\S/) @MaxLength(200) title!: string;
  @IsString()
  @Matches(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/)
  language!: string;
  @IsString() @Matches(/\S/) @MaxLength(2000) credits!: string;
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  sourceUrl!: string;
  @IsString() @Matches(/\S/) @MaxLength(500) license!: string;
}
export class CatalogQueryDto {
  @ValidateIf((_, v) => v !== undefined) @IsString() @MaxLength(200) q?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(100)
  genre?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/)
  language?: string;
  @IsOptional() @IsEnum(MangaStatus) status?: MangaStatus;
  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(['updated', 'popular', 'title'])
  sort?: 'updated' | 'popular' | 'title';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
}
export class LatestChaptersQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(24) limit = 12;
}
