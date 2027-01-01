import { LivePixWebhookGuard } from '@/billing/livepix-webhook.guard';
import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { GachaService } from '@/gacha/gacha.service';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { VerifiedGuard } from '@/auth/verified.guard';
import { Public } from '@/auth/decorators/public.decorator';
import { LivePixService } from '@/billing/livepix.service';
import { PrismaService } from '@/prisma/prisma.service';
import { GachaConfigService } from '@/gacha/gacha-config.service';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';

interface LivePixWebhookBody {
  event?: string;
  resource?: { reference?: string; type?: string };
}

@ApiTags('gacha-bypass')
@Controller('gacha/bypass')
export class GachaBypassController {
  private readonly logger = new Logger(GachaBypassController.name);

  constructor(
    private readonly gacha: GachaService,
    private readonly livepix: LivePixService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly gachaConfig: GachaConfigService,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Cria intenção de desbloqueio de claim via Pix (R$2,99)',
  })
  async create(@Req() req: AuthenticatedRequest) {
    const status = await this.gacha.status(req.user.id);
    if (status.canClaim) {
      return { alreadyUnlocked: true as const };
    }
    const userId = req.user.id;
    const amountCents = this.gachaConfig.bypassPriceCents;
    // Reserva curta por titular. Nenhum I/O do provedor dentro da transação.
    const intent = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const active = await tx.gachaBypass.findFirst({
        where: {
          userId,
          status: { in: ['PENDING', 'CREATING'] },
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (active?.status === 'CREATING') {
        throw new ConflictException(
          'Checkout em criação. Consulte novamente em instantes.',
        );
      }
      if (active) return { active };
      const reference = 'creating:' + randomUUID();
      await tx.gachaBypass.create({
        data: {
          reference,
          userId,
          amount: amountCents,
          status: 'CREATING',
          expiresAt: new Date(Date.now() + 120_000),
        },
      });
      return { reference };
    });
    if (intent.active) {
      const { reference, amount, checkoutUrl } = intent.active;
      if (await this.livepix.isPaid(reference, amount)) {
        await this.settle(reference, userId);
        return { unlocked: true as const };
      }
      if (!checkoutUrl) {
        throw new ConflictException(
          'Já existe uma cobrança pendente. Aguarde sua expiração.',
        );
      }
      return { reference, amountCents: amount, checkoutUrl };
    }
    const frontend =
      this.config.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    let checkout: { reference: string; checkoutUrl: string };
    try {
      const name = await this.displayName(req.user.id);
      checkout = await this.livepix.createBypassCharge(
        name,
        amountCents,
        `${frontend.replace(/\/$/, '')}/gacha?bypass=pending`,
      );
      await this.prisma.gachaBypass.update({
        where: { reference: intent.reference, userId, status: 'CREATING' },
        data: {
          ...checkout,
          status: 'PENDING',
          expiresAt: new Date(Date.now() + this.gachaConfig.bypassTtlMs),
        },
      });
    } catch (err) {
      await this.prisma.gachaBypass
        .deleteMany({
          where: { reference: intent.reference, userId, status: 'CREATING' },
        })
        .catch(() => undefined);
      throw err;
    }
    return { ...checkout, amountCents };
  }

  @Get(':reference')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Consulta status da intenção de desbloqueio' })
  async poll(
    @Req() req: AuthenticatedRequest,
    @Param('reference') reference: string,
  ) {
    const intent = await this.prisma.gachaBypass.findFirst({
      where: { reference, userId: req.user.id },
    });
    if (!intent) throw new NotFoundException('Intenção não encontrada.');
    if (intent.status === 'PAID') return { status: 'PAID' as const };
    if (intent.status === 'REVERSED') return { status: 'REVERSED' as const };
    if (intent.status !== 'PENDING') return { status: 'PENDING' as const };
    const paid = await this.livepix.isPaid(intent.reference, intent.amount);
    if (paid) {
      await this.settle(intent.reference, intent.userId);
      return { status: 'PAID' as const };
    }
    if (intent.expiresAt.getTime() <= Date.now()) {
      return { status: 'EXPIRED' as const };
    }
    return { status: 'PENDING' as const };
  }

  @UseGuards(LivePixWebhookGuard)
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @Public()
  @ApiOperation({
    summary: 'Webhook LivePix — confirma pagamento e libera claim',
  })
  async webhook(@Body() body: LivePixWebhookBody) {
    const reference = body.resource?.reference;
    if (body.event === 'payment.reversed') {
      if (reference) {
        await this.prisma.gachaBypass.updateMany({
          where: { reference, status: 'PENDING' },
          data: { status: 'REVERSED' },
        });
        this.logger.warn(
          `[gacha-bypass] payment.reversed recebido para conciliação manual (ref=${reference})`,
        );
      }
      return { ok: true as const };
    }
    if (!reference) return { ok: true as const };
    // ponytail: valida contra a API antes de liberar; webhook é só gatilho.
    const intent = await this.prisma.gachaBypass.findUnique({
      where: { reference },
    });
    if (!intent || intent.status !== 'PENDING') return { ok: true as const };
    const paid = await this.livepix.isPaid(reference, intent.amount);
    if (paid) await this.settle(reference, intent.userId);
    return { ok: true as const };
  }

  private async displayName(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { userName: true, name: true },
    });
    return user?.userName ?? user?.name ?? 'animesice';
  }

  private async settle(reference: string, userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const settled = await tx.gachaBypass.updateMany({
        where: { reference, userId, status: 'PENDING' },
        data: { status: 'PAID', paidAt: new Date() },
      });
      if (settled.count === 1) await this.gacha.unlockClaim(userId, tx);
    });
  }
}
