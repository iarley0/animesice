import { LivePixWebhookGuard } from '@/billing/livepix-webhook.guard';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { VerifiedGuard } from '@/auth/verified.guard';
import { Public } from '@/auth/decorators/public.decorator';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { CreateCrystalCheckoutDto } from '@/gacha/economy/economy.dto';
import { CrystalPurchaseService } from './crystal-purchase.service';

export interface LivePixCrystalWebhook {
  event?: string;
  resource?: { reference?: string };
}

@ApiTags('crystal-purchases')
@Controller('billing/crystals')
export class CrystalPurchaseController {
  private readonly logger = new Logger(CrystalPurchaseController.name);

  constructor(private readonly purchases: CrystalPurchaseService) {}

  @Post('checkout')
  @UseGuards(JwtAuthGuard, VerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  checkout(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateCrystalCheckoutDto,
  ) {
    return this.purchases.checkout(
      req.user.id,
      dto.packageId,
      dto.idempotencyKey,
    );
  }

  @Public()
  @UseGuards(LivePixWebhookGuard)
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Headers('x-livepix-webhook-secret') secret: string | undefined,
    @Body() body: LivePixCrystalWebhook,
  ) {
    this.purchases.assertWebhookSecret(secret);
    const reference = body.resource?.reference;
    if (!reference) throw new BadRequestException('Webhook sem referência.');
    const isReversal = body.event === 'payment.reversed';
    if (
      !isReversal &&
      !['new', 'payment.paid', 'payment.completed'].includes(body.event ?? '')
    ) {
      throw new BadRequestException('Evento inválido.');
    }
    try {
      if (isReversal) {
        await this.purchases.reverse(reference);
      } else {
        await this.purchases.settle(reference);
      }
    } catch (err) {
      if (
        err instanceof NotFoundException ||
        err instanceof ConflictException
      ) {
        this.logger.warn(
          `[crystal-purchase] webhook ignorado (${body.event ?? 'unknown'}, ref=${reference}): ${err.message}`,
        );
        return { ok: true };
      }
      throw err;
    }
    return { ok: true };
  }
}
