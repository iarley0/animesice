import {
  IsOptional,
  IsString,
  MaxLength,
  IsEnum,
  IsIn,
  IsBooleanString,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { AnimeFormat, AudioType } from '@prisma/client';
import { Type } from 'class-transformer';

class DiscoveryDto {
  @IsOptional() @IsString() @MaxLength(80) genre?: string;
  @IsOptional() @IsEnum(AudioType) audio?: AudioType;
}
export class RandomDto extends DiscoveryDto {
  @IsOptional() @IsEnum(AnimeFormat) type?: AnimeFormat;
  @IsOptional() @IsString() @MaxLength(80) mood?: string;
  @IsOptional() @IsString() @MaxLength(80) tag?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5000)
  minEpisodes?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5000)
  maxEpisodes?: number;
  @IsOptional()
  @IsIn(['favorites', 'saved', 'owned', 'all', 'watchlist'])
  listMode?: 'favorites' | 'saved' | 'owned' | 'all' | 'watchlist';
  @IsOptional() @IsString() @MaxLength(100) listSlug?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  minRating?: number;
  @IsOptional() @IsBooleanString() excludeWatched?: string;
  @IsOptional() @IsBooleanString() excludeInLists?: string;
  @IsOptional() @IsString() @MaxLength(2000) excludeIds?: string;
}
export class TrendsDto extends DiscoveryDto {
  @IsOptional() @IsIn(['24h', '7d', '30d']) window: '24h' | '7d' | '30d' =
    '24h';
}
