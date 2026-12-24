import { IsDateString, IsString, MaxLength } from 'class-validator';

export class CreateAnimeClubDto {
  @IsString()
  @MaxLength(80)
  listSlug!: string;

  @IsString()
  @MaxLength(120)
  animeSlug!: string;

  @IsDateString()
  firstMeetingAt!: string;
}

export class CreateClubDiscussionMessageDto {
  @IsString()
  @MaxLength(500)
  content!: string;
}
