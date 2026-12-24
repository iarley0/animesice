import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OptionalJwtAuthGuard } from '@/auth/optional-jwt-auth.guard';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { SeasonsService } from '@/seasons/seasons.service';

@ApiTags('seasons')
@Controller()
export class SeasonsController {
  constructor(private readonly seasonsService: SeasonsService) {}

  @Get('seasons/rules')
  @ApiOperation({ summary: 'Regras públicas de XP e temporadas' })
  getRules() {
    return this.seasonsService.getPublicRules();
  }

  @Get('seasons/active')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Temporada ativa em destaque e progresso do usuário logado',
  })
  getActive(@Req() req: AuthenticatedRequest) {
    return this.seasonsService.getActiveSeasonHighlight(req.user?.id);
  }

  @Get('seasons/me/legacy')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Histórico de temporadas e badges do usuário logado',
  })
  getMyLegacy(@Req() req: AuthenticatedRequest) {
    return this.seasonsService.getUserLegacyHistory(req.user.id, req.user.id);
  }

  @Get('users/:userId/legacy')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Histórico de temporadas e badges de um perfil' })
  getUserLegacy(
    @Param('userId') userId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.seasonsService.getUserLegacyHistory(userId, req.user?.id);
  }

  @Post('admin/seasons/close')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Encerrar temporada ativa de forma idempotente e iniciar próxima',
  })
  closeSeason(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      seasonCode?: string;
      nextSeasonCode?: string;
      nextSeasonName?: string;
      nextSeasonTheme?: string;
    },
  ) {
    return this.seasonsService.closeActiveSeason({
      seasonCode: body?.seasonCode,
      closedById: req.user.id,
      nextSeasonCode: body?.nextSeasonCode,
      nextSeasonName: body?.nextSeasonName,
      nextSeasonTheme: body?.nextSeasonTheme,
    });
  }
}
