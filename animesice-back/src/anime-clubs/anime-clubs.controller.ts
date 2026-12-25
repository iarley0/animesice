import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { AnimeClubsService } from './anime-clubs.service';
import {
  CreateAnimeClubDto,
  CreateClubDiscussionMessageDto,
} from './dto/create-anime-club.dto';

@ApiTags('anime-clubs')
@Controller('anime-clubs')
export class AnimeClubsController {
  constructor(private readonly service: AnimeClubsService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.service.get(slug);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Vincular uma Lista pública a reuniões semanais no Watch2Gether',
  })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateAnimeClubDto) {
    return this.service.create(
      req.user.id,
      dto.listSlug,
      dto.animeSlug,
      dto.firstMeetingAt,
    );
  }

  @Get(':slug/episodes/:episodeNumber/discussion')
  discussion(
    @Param('slug') slug: string,
    @Param('episodeNumber', ParseIntPipe) episodeNumber: number,
  ) {
    return this.service.discussion(slug, episodeNumber);
  }

  @Post(':slug/episodes/:episodeNumber/discussion')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  postDiscussion(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Param('episodeNumber', ParseIntPipe) episodeNumber: number,
    @Body() dto: CreateClubDiscussionMessageDto,
  ) {
    return this.service.postDiscussion(
      req.user.id,
      slug,
      episodeNumber,
      dto.content,
    );
  }
}
