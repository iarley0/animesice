import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { CalendarService } from './calendar.service';

@ApiTags('calendar')
@ApiBearerAuth('JWT-auth')
@Controller('calendar')
@UseGuards(JwtAuthGuard)
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Get('me')
  @ApiOperation({
    summary:
      'Calendário semanal personalizado (favoritos + listas salvas/criadas) no fuso do usuário',
  })
  @ApiQuery({
    name: 'timezone',
    required: false,
    type: String,
    description: 'Override opcional de fuso IANA (ex.: Asia/Tokyo)',
  })
  @ApiResponse({ status: 200, description: 'Calendário semanal agrupado' })
  getMyCalendar(
    @Req() req: AuthenticatedRequest,
    @Query('timezone') timezone?: string,
  ) {
    return this.calendarService.getMyCalendar(req.user.id, timezone);
  }
}
