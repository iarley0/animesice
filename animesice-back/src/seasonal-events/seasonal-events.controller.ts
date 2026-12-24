import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '@/auth/optional-jwt-auth.guard';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { SeasonalEventsService } from './seasonal-events.service';
import { SeasonalEventVoteDto } from './dto/seasonal-event-vote.dto';

@ApiTags('seasonal-events')
@Controller('seasonal-events')
export class SeasonalEventsController {
  constructor(private readonly service: SeasonalEventsService) {}

  @Get('current')
  @UseGuards(OptionalJwtAuthGuard)
  getCurrent(@Req() req: AuthenticatedRequest) {
    return this.service.getCurrent(req.user?.id);
  }

  @Post('vote')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Votar uma vez em uma categoria do evento atual' })
  vote(@Req() req: AuthenticatedRequest, @Body() dto: SeasonalEventVoteDto) {
    return this.service.vote(req.user.id, dto.category, dto.optionKey);
  }
}
