import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { RoomStatus } from '@prisma/client';
import { OptionalJwtAuthGuard } from '@/auth/optional-jwt-auth.guard';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { VerifiedGuard } from '@/auth/verified.guard';
import { RoomService } from '@/room/room.service';
import { RoomGateway } from '@/room/room.gateway';
import { CreateRoomDto } from '@/room/dto/create-room.dto';
import { JoinRoomGuestDto } from '@/room/dto/join-room.dto';
import {
  AddQueueItemDto,
  AdvanceQueueDto,
  CreateInviteDto,
  ReorderQueueDto,
  SaveRoomProgressDto,
  ToggleRoomLockDto,
  TransferHostDto,
  UpdateScheduleDto,
  UpdateVisibilityDto,
} from '@/room/dto/room-actions.dto';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { randomUUID } from 'crypto';
import { normalizeGuestName, signGuestToken } from '@/room/room.utils';
import { Throttle } from '@nestjs/throttler';

const GUEST_TTL_MS = 24 * 60 * 60 * 1000;

@ApiTags('room')
@Controller('room')
export class RoomController {
  constructor(
    private readonly roomService: RoomService,
    private readonly roomGateway: RoomGateway,
  ) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Lobby de salas públicas e histórico do usuário' })
  lobby(
    @Req() req: AuthenticatedRequest,
    @Query('animeSlug') animeSlug?: string,
  ) {
    return this.roomService.lobby(req.user?.id, animeSlug);
  }

  @Get('history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Histórico "Continuar com a sala" do usuário' })
  history(@Req() req: AuthenticatedRequest, @Query('limit') limit?: string) {
    const parsed = limit ? parseInt(limit, 10) : 10;
    return this.roomService.getUserHistory(
      req.user.id,
      Number.isFinite(parsed) ? parsed : 10,
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Criar ou agendar sala de watch party' })
  @ApiResponse({ status: 201, description: 'Sala criada' })
  @ApiResponse({
    status: 400,
    description: 'Data inválida ou episódio inválido',
  })
  @ApiResponse({ status: 401, description: 'Não autenticado' })
  @ApiResponse({ status: 403, description: 'Conta não verificada' })
  @ApiResponse({ status: 404, description: 'Anime ou episódio não encontrado' })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateRoomDto) {
    return this.roomService.createRoom(req.user.id, dto);
  }

  @Get(':slug')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Obter detalhes da sala por slug' })
  @ApiResponse({ status: 200, description: 'Sala encontrada' })
  @ApiResponse({
    status: 403,
    description: 'Convite ausente/inválido/expirado',
  })
  @ApiResponse({ status: 404, description: 'Sala não encontrada ou expirada' })
  getBySlug(
    @Param('slug') slug: string,
    @Req() req: AuthenticatedRequest,
    @Query('invite') invite?: string,
  ) {
    return this.roomService.getRoomDetails(slug, req.user?.id, invite);
  }

  @Post(':slug/guest')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Criar sessão de convidado para entrar na sala sem cadastro',
  })
  @ApiResponse({ status: 201, description: 'Sessão de convidado criada' })
  async joinAsGuest(
    @Param('slug') slug: string,
    @Body() dto: JoinRoomGuestDto,
  ) {
    const room = await this.roomService.getRoomBySlug(slug, {
      allowEnded: false,
    });
    this.roomService.assertCanAccessRoom(room, undefined, dto.inviteToken);
    const exp = Math.min(Date.now() + GUEST_TTL_MS, room.expiresAt.getTime());
    const guestId = `guest-${randomUUID()}`;
    const guestName = normalizeGuestName(dto.nickname);
    const guestToken = signGuestToken(
      {
        kind: 'room-guest',
        gid: guestId,
        name: guestName,
        roomId: room.id,
        slug: room.slug,
        exp,
      },
      this.roomService.getGuestSecret(),
    );
    return {
      guestToken,
      guest: { id: guestId, name: guestName, isGuest: true as const },
      expiresInMs: Math.max(0, exp - Date.now()),
    };
  }

  @Patch(':slug/schedule')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Atualizar agendamento ou visibilidade (host)' })
  async updateSchedule(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: UpdateScheduleDto,
  ) {
    const result = await this.roomService.updateSchedule(
      req.user.id,
      slug,
      dto,
    );
    if (result.previousStatus !== result.room.status) {
      this.roomGateway.emitRoomStatusChanged({
        roomId: result.room.id,
        slug: result.room.slug,
        previousStatus: result.previousStatus,
        status: result.room.status,
        startedAt:
          result.room.status === RoomStatus.LIVE
            ? new Date().toISOString()
            : undefined,
      });
    }
    return result.room;
  }

  @Post(':slug/start')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Iniciar sala agendada (SCHEDULED -> LIVE)' })
  async start(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    const started = await this.roomService.startRoom(req.user.id, slug);
    this.roomGateway.emitRoomStatusChanged({
      roomId: started.id,
      slug: started.slug,
      previousStatus: started.previousStatus,
      status: RoomStatus.LIVE,
      startedAt: started.startedAt,
    });
    return started;
  }

  @Post(':slug/end')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Encerrar sala (host)' })
  async end(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    const ended = await this.roomService.endRoom(req.user.id, slug);
    this.roomGateway.emitRoomStatusChanged({
      roomId: ended.id,
      slug: ended.slug,
      previousStatus: ended.previousStatus,
      status: RoomStatus.ENDED,
      endedAt: ended.endedAt,
    });
    return ended;
  }

  @Post(':slug/invite')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Gerar ou rotacionar link de convite (host)' })
  createInvite(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: CreateInviteDto,
  ) {
    return this.roomService.generateInvite(req.user.id, slug, dto.ttlHours);
  }

  @Delete(':slug/invite')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Revogar link de convite ativo (host)' })
  revokeInvite(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.roomService.revokeInvite(req.user.id, slug);
  }

  @Patch(':slug/visibility')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Alternar sala pública vs somente convite (host)' })
  updateVisibility(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: UpdateVisibilityDto,
  ) {
    return this.roomService.updateVisibility(req.user.id, slug, dto.isPublic);
  }

  @Patch(':slug/lock')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Travar/destravar controles do player (host)' })
  async toggleLock(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: ToggleRoomLockDto,
  ) {
    const updated = await this.roomService.toggleLock(
      req.user.id,
      slug,
      dto.locked,
    );
    this.roomGateway.emitRoomLockChanged({
      roomId: updated.id,
      slug: updated.slug,
      controlLocked: updated.controlLocked,
    });
    return updated;
  }

  @Post(':slug/transfer-host')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Transferir host para outro usuário' })
  async transferHost(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: TransferHostDto,
  ) {
    const transferred = await this.roomService.transferHost(
      req.user.id,
      slug,
      dto.targetUserId,
    );
    this.roomGateway.emitHostChanged(transferred);
    return transferred;
  }

  @Get(':slug/queue')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Listar fila persistida da sala' })
  async getQueue(
    @Param('slug') slug: string,
    @Req() req: AuthenticatedRequest,
    @Query('invite') invite?: string,
  ) {
    const room = await this.roomService.getRoomBySlug(slug, {
      allowEnded: true,
    });
    this.roomService.assertCanAccessRoom(room, req.user?.id, invite);
    return this.roomService.getQueueItems(room.id);
  }

  @Post(':slug/queue')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Adicionar episódio à fila (host)' })
  async addQueueItem(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: AddQueueItemDto,
  ) {
    const updated = await this.roomService.addQueueItem(req.user.id, slug, dto);
    this.roomGateway.emitQueueUpdated(updated);
    return updated;
  }

  @Patch(':slug/queue/reorder')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Reordenar fila da sala (host)' })
  async reorderQueue(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: ReorderQueueDto,
  ) {
    const updated = await this.roomService.reorderQueue(
      req.user.id,
      slug,
      dto.orderedIds,
    );
    this.roomGateway.emitQueueUpdated(updated);
    return updated;
  }

  @Post(':slug/queue/next')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Avançar para o próximo episódio da fila (host)' })
  async advanceQueue(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: AdvanceQueueDto,
  ) {
    const updated = await this.roomService.advanceQueue(req.user.id, slug, {
      skipped: dto?.skipped,
      reason: 'next',
    });
    if (updated.advanced) {
      this.roomGateway.emitQueueUpdated({
        roomId: updated.roomId,
        slug: updated.slug,
        animeSlug: updated.animeSlug,
        episodeNumber: updated.episodeNumber,
        queue: updated.queue,
        queueItems: updated.queueItems,
        reason: 'next',
      });
    }
    return updated;
  }

  @Delete(':slug/queue/:itemId')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Remover item da fila (host)' })
  async removeQueueItem(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
  ) {
    const updated = await this.roomService.removeQueueItem(
      req.user.id,
      slug,
      itemId,
    );
    this.roomGateway.emitQueueUpdated(updated);
    return updated;
  }

  @Patch(':slug/progress')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Salvar progresso para "Continuar com a sala"' })
  saveProgress(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: SaveRoomProgressDto,
    @Query('invite') invite?: string,
  ) {
    return this.roomService.saveProgress(
      req.user.id,
      slug,
      dto.episodeNumber,
      dto.progressSec,
      { inviteToken: invite },
    );
  }

  @Get(':slug/messages')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Carregar histórico de mensagens da sala' })
  async getMessages(
    @Param('slug') slug: string,
    @Req() req: AuthenticatedRequest,
    @Query('invite') invite?: string,
  ) {
    const room = await this.roomService.getRoomBySlug(slug, {
      allowEnded: true,
    });
    this.roomService.assertCanAccessRoom(room, req.user?.id, invite);
    return this.roomService.getMessages(room.id);
  }

  @Delete(':slug')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Deletar sala (apenas host)' })
  @ApiResponse({ status: 200, description: 'Sala deletada' })
  @ApiResponse({ status: 403, description: 'Sem permissão' })
  delete(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.roomService
      .getRoomBySlug(slug, { allowEnded: true })
      .then((room) => this.roomService.deleteRoom(req.user.id, room.id));
  }
}
