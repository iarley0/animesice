import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '@/prisma/prisma.service';

type Payment = {
  clientId?: string;
  event?: string;
  reference?: string;
  resource?: { id?: string; type?: string; reference?: string };
};

function validId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 200 &&
    !/[\s\p{Cc}]/u.test(value)
  );
}

@Injectable()
export class LivePixWebhookGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context
      .switchToHttp()
      .getRequest<Request<unknown, unknown, Payment>>();
    const { clientId, resource, event, reference } = req.body ?? {};
    const expected = this.config.get<string>('LIVEPIX_CLIENT_ID');
    if (!expected || clientId !== expected) throw new ForbiddenException();

    const secret = this.config.get<string>('LIVEPIX_WEBHOOK_SECRET');
    const supplied = req.get('x-livepix-webhook-secret');
    if (
      !secret ||
      !supplied ||
      Buffer.byteLength(secret) !== Buffer.byteLength(supplied) ||
      !timingSafeEqual(Buffer.from(secret), Buffer.from(supplied))
    ) {
      throw new ForbiddenException();
    }

    if (
      !resource ||
      !validId(resource.reference) ||
      !validId(resource.id) ||
      resource.type !== 'payment' ||
      (reference !== undefined && reference !== resource.reference) ||
      (event !== 'new' &&
        event !== 'payment.paid' &&
        event !== 'payment.completed' &&
        event !== 'payment.reversed')
    ) {
      throw new BadRequestException('Evento de pagamento inválido.');
    }

    // Contrato privado do intermediário. LivePix não documenta estorno assinado.
    if (event === 'payment.reversed') {
      const key = this.config.get<string>('LIVEPIX_REVERSAL_SIGNING_KEY');
      const time = req.get('x-animesice-timestamp') ?? '';
      const signature = req.get('x-animesice-signature') ?? '';
      if (
        !key ||
        key.length < 32 ||
        key === secret ||
        !/^\d{10}$/.test(time) ||
        Math.abs(Date.now() / 1000 - Number(time)) > 300 ||
        !/^[a-f0-9]{64}$/.test(signature)
      ) {
        throw new ForbiddenException();
      }
      const bytes = createHmac('sha256', key)
        .update(
          JSON.stringify([
            time,
            req.path,
            clientId,
            event,
            resource.id,
            resource.reference,
          ]),
        )
        .digest();
      if (!timingSafeEqual(bytes, Buffer.from(signature, 'hex'))) {
        throw new ForbiddenException();
      }
    }

    // Não consome o evento antes da liquidação. Uma falha pode ser reenviada,
    // mas o ID do pagamento nunca pode mudar de referência (nem a referência
    // pode ser associada a outro resourceId no mesmo tipo de evento).
    const eventKind = event === 'payment.reversed' ? 'reversal' : 'payment';
    let receipt: { resourceId: string; reference: string } | null;
    try {
      receipt = await this.prisma.livePixReceipt.upsert({
        where: {
          eventKind_resourceId: { eventKind, resourceId: resource.id },
        },
        create: {
          eventKind,
          resourceId: resource.id,
          reference: resource.reference,
        },
        update: {},
      });
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        (err as { code?: unknown }).code === 'P2002'
      ) {
        // Entrega concorrente legítima com o mesmo (eventKind, resourceId, reference)
        // pode disputar o INSERT do upsert: consulta o registro vencedor antes de rejeitar.
        receipt = await this.prisma.livePixReceipt.findUnique({
          where: {
            eventKind_resourceId: { eventKind, resourceId: resource.id },
          },
        });
        if (!receipt) {
          throw new ForbiddenException();
        }
      } else {
        throw err;
      }
    }
    if (receipt.reference !== resource.reference) {
      throw new ForbiddenException();
    }
    return true;
  }
}
