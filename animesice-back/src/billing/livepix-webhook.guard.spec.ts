import { createHmac } from 'node:crypto';
import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LivePixWebhookGuard } from './livepix-webhook.guard';
import type { PrismaService } from '@/prisma/prisma.service';

const CLIENT_ID = 'client-123';
const SECRET = 'webhook-secret-with-enough-length';
const REVERSAL_KEY = 'r'.repeat(40);

function makeCtx(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  const normalized = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  const req = {
    body,
    path: '/api/vip/webhook',
    get: (name: string) => normalized[name.toLowerCase()],
  };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe('LivePixWebhookGuard', () => {
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'LIVEPIX_CLIENT_ID') return CLIENT_ID;
      if (key === 'LIVEPIX_WEBHOOK_SECRET') return SECRET;
      if (key === 'LIVEPIX_REVERSAL_SIGNING_KEY') return REVERSAL_KEY;
      return undefined;
    }),
  } as unknown as ConfigService;

  const prisma = {
    livePixReceipt: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
    },
  } as unknown as PrismaService;

  const guard = new LivePixWebhookGuard(config, prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.livePixReceipt.upsert as jest.Mock).mockResolvedValue({
      eventKind: 'payment',
      resourceId: 'pay-1',
      reference: 'ref-1',
    });
    (prisma.livePixReceipt.findUnique as jest.Mock).mockResolvedValue(null);
  });

  const validBody = {
    clientId: CLIENT_ID,
    event: 'payment.completed',
    resource: { id: 'pay-1', type: 'payment', reference: 'ref-1' },
  };

  it('aceita evento de pagamento válido e persiste recibo', async () => {
    await expect(
      guard.canActivate(
        makeCtx(validBody, { 'x-livepix-webhook-secret': SECRET }),
      ),
    ).resolves.toBe(true);
    expect(prisma.livePixReceipt.upsert).toHaveBeenCalledWith({
      where: {
        eventKind_resourceId: { eventKind: 'payment', resourceId: 'pay-1' },
      },
      create: {
        eventKind: 'payment',
        resourceId: 'pay-1',
        reference: 'ref-1',
      },
      update: {},
    });
  });

  it('rejeita clientId divergente', async () => {
    await expect(
      guard.canActivate(
        makeCtx(
          { ...validBody, clientId: 'other' },
          { 'x-livepix-webhook-secret': SECRET },
        ),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejeita segredo de webhook inválido', async () => {
    await expect(
      guard.canActivate(
        makeCtx(validBody, { 'x-livepix-webhook-secret': 'wrong' }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejeita evento desconhecido ou payload inválido', async () => {
    await expect(
      guard.canActivate(
        makeCtx(
          { ...validBody, event: 'unknown.event' },
          { 'x-livepix-webhook-secret': SECRET },
        ),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('bloqueia estorno sem assinatura HMAC válida', async () => {
    const reversalBody = { ...validBody, event: 'payment.reversed' };
    await expect(
      guard.canActivate(
        makeCtx(reversalBody, { 'x-livepix-webhook-secret': SECRET }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('aceita estorno com assinatura HMAC e timestamp válidos', async () => {
    const reversalBody = { ...validBody, event: 'payment.reversed' };
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', REVERSAL_KEY)
      .update(
        JSON.stringify([
          timestamp,
          '/api/vip/webhook',
          CLIENT_ID,
          'payment.reversed',
          'pay-1',
          'ref-1',
        ]),
      )
      .digest('hex');

    await expect(
      guard.canActivate(
        makeCtx(reversalBody, {
          'x-livepix-webhook-secret': SECRET,
          'x-animesice-timestamp': timestamp,
          'x-animesice-signature': signature,
        }),
      ),
    ).resolves.toBe(true);
  });

  it('rejeita reutilização de resourceId para outra referência', async () => {
    (prisma.livePixReceipt.upsert as jest.Mock).mockResolvedValue({
      resourceId: 'pay-1',
      reference: 'other-ref',
    });
    await expect(
      guard.canActivate(
        makeCtx(validBody, { 'x-livepix-webhook-secret': SECRET }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejeita referência duplicada associada a outro resourceId (P2002) com 403', async () => {
    (prisma.livePixReceipt.upsert as jest.Mock).mockRejectedValue({
      code: 'P2002',
    });
    (prisma.livePixReceipt.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(
      guard.canActivate(
        makeCtx(validBody, { 'x-livepix-webhook-secret': SECRET }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('aceita entrega concorrente legítima (P2002 com mesmo eventKind/resourceId/reference)', async () => {
    (prisma.livePixReceipt.upsert as jest.Mock).mockRejectedValue({
      code: 'P2002',
    });
    (prisma.livePixReceipt.findUnique as jest.Mock).mockResolvedValue({
      eventKind: 'payment',
      resourceId: 'pay-1',
      reference: 'ref-1',
    });
    await expect(
      guard.canActivate(
        makeCtx(validBody, { 'x-livepix-webhook-secret': SECRET }),
      ),
    ).resolves.toBe(true);
  });

  it('aceita estorno com resource.id distinto usando eventKind=reversal sem colidir com pagamento', async () => {
    const reversalBody = {
      clientId: CLIENT_ID,
      event: 'payment.reversed',
      resource: { id: 'rev-99', type: 'payment', reference: 'ref-1' },
    };
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', REVERSAL_KEY)
      .update(
        JSON.stringify([
          timestamp,
          '/api/vip/webhook',
          CLIENT_ID,
          'payment.reversed',
          'rev-99',
          'ref-1',
        ]),
      )
      .digest('hex');

    await expect(
      guard.canActivate(
        makeCtx(reversalBody, {
          'x-livepix-webhook-secret': SECRET,
          'x-animesice-timestamp': timestamp,
          'x-animesice-signature': signature,
        }),
      ),
    ).resolves.toBe(true);
    expect(prisma.livePixReceipt.upsert).toHaveBeenCalledWith({
      where: {
        eventKind_resourceId: { eventKind: 'reversal', resourceId: 'rev-99' },
      },
      create: {
        eventKind: 'reversal',
        resourceId: 'rev-99',
        reference: 'ref-1',
      },
      update: {},
    });
  });

  it('rejeita estorno com timestamp expirado', async () => {
    const reversalBody = { ...validBody, event: 'payment.reversed' };
    const staleTimestamp = String(Math.floor(Date.now() / 1000) - 600);
    const signature = createHmac('sha256', REVERSAL_KEY)
      .update(
        JSON.stringify([
          staleTimestamp,
          '/api/vip/webhook',
          CLIENT_ID,
          'payment.reversed',
          'pay-1',
          'ref-1',
        ]),
      )
      .digest('hex');

    await expect(
      guard.canActivate(
        makeCtx(reversalBody, {
          'x-livepix-webhook-secret': SECRET,
          'x-animesice-timestamp': staleTimestamp,
          'x-animesice-signature': signature,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejeita estorno quando chave de estorno é curta ou igual ao segredo', async () => {
    const reversalBody = { ...validBody, event: 'payment.reversed' };
    const timestamp = String(Math.floor(Date.now() / 1000));
    const weakConfig = {
      get: jest.fn((key: string) => {
        if (key === 'LIVEPIX_CLIENT_ID') return CLIENT_ID;
        if (key === 'LIVEPIX_WEBHOOK_SECRET') return SECRET;
        if (key === 'LIVEPIX_REVERSAL_SIGNING_KEY') return SECRET;
        return undefined;
      }),
    } as unknown as ConfigService;
    const weakGuard = new LivePixWebhookGuard(weakConfig, prisma);
    const signature = createHmac('sha256', SECRET)
      .update(
        JSON.stringify([
          timestamp,
          '/api/vip/webhook',
          CLIENT_ID,
          'payment.reversed',
          'pay-1',
          'ref-1',
        ]),
      )
      .digest('hex');

    await expect(
      weakGuard.canActivate(
        makeCtx(reversalBody, {
          'x-livepix-webhook-secret': SECRET,
          'x-animesice-timestamp': timestamp,
          'x-animesice-signature': signature,
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
