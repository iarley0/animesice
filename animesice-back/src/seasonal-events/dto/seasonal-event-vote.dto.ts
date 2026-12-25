import { IsString, MaxLength } from 'class-validator';

export class SeasonalEventVoteDto {
  @IsString()
  @MaxLength(64)
  category!: string;

  @IsString()
  @MaxLength(64)
  optionKey!: string;
}
