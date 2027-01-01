import { LivePixWebhookGuard } from './livepix-webhook.guard';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  CrystalPurchaseController,
  LivePixCrystalWebhook,
} from './crystal-purchase.controller';
import { CrystalPurchaseService } from './crystal-purchase.service';
import { AuthenticatedRequest } from '@/common/interfaces/request.interface';

describe('CrystalPurchaseController', () => {
  let controller: CrystalPurchaseController;
  const mockPurchases = {
    checkout: jest.fn(),
    assertWebhookSecret: jest.fn(),
    settle: jest.fn(),
    reverse: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CrystalPurchaseController],
      providers: [{ provide: CrystalPurchaseService, useValue: mockPurchases }],
    })
      .overrideGuard(LivePixWebhookGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(CrystalPurchaseController);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('checkout', () => {
    it('delegates to service with user id and dto', async () => {
      const req = { user: { id: 'user-1' } } as AuthenticatedRequest;
      const dto = { packageId: 'pkg-1', idempotencyKey: 'key-1' };
      mockPurchases.checkout.mockResolvedValue({ id: 'pur-1' });

      const result = await controller.checkout(req, dto as any);

      expect(mockPurchases.checkout).toHaveBeenCalledWith(
        'user-1',
        'pkg-1',
        'key-1',
      );
      expect(result).toEqual({ id: 'pur-1' });
    });
  });

  describe('webhook', () => {
    it('confirma com HTTP 200', () => {
      expect(
        Reflect.getMetadata(
          '__httpCode__',
          CrystalPurchaseController.prototype.webhook,
        ),
      ).toBe(200);
    });
    it('calls settle for payment.completed event', async () => {
      const body: LivePixCrystalWebhook = {
        event: 'payment.completed',
        resource: { reference: 'ref-1' },
      };
      mockPurchases.settle.mockResolvedValue({ status: 'PAID' });

      await expect(controller.webhook('valid-secret', body)).resolves.toEqual({
        ok: true,
      });

      expect(mockPurchases.assertWebhookSecret).toHaveBeenCalledWith(
        'valid-secret',
      );
      expect(mockPurchases.settle).toHaveBeenCalledWith('ref-1');
      expect(mockPurchases.reverse).not.toHaveBeenCalled();
    });

    it('calls reverse for payment.reversed event', async () => {
      const body: LivePixCrystalWebhook = {
        event: 'payment.reversed',
        resource: { reference: 'ref-2' },
      };
      mockPurchases.reverse.mockResolvedValue({ status: 'REVERSED' });

      await controller.webhook('valid-secret', body);

      expect(mockPurchases.reverse).toHaveBeenCalledWith('ref-2');
      expect(mockPurchases.settle).not.toHaveBeenCalled();
    });

    it('throws BadRequestException if reference is missing', async () => {
      const body: LivePixCrystalWebhook = {
        event: 'payment.completed',
        resource: {},
      };

      await expect(controller.webhook('secret', body)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException if resource is undefined', async () => {
      const body: LivePixCrystalWebhook = { event: 'payment.completed' };

      await expect(controller.webhook('secret', body)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects unknown event type', async () => {
      const body: LivePixCrystalWebhook = {
        event: 'some.other.event',
        resource: { reference: 'ref-3' },
      };
      mockPurchases.settle.mockResolvedValue({ status: 'PENDING' });

      await expect(controller.webhook('secret', body)).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPurchases.settle).not.toHaveBeenCalled();
    });

    it('returns HTTP 200 ok when reference is unknown or already reversed/expired', async () => {
      mockPurchases.settle.mockRejectedValueOnce(
        new NotFoundException('Compra não encontrada.'),
      );
      await expect(
        controller.webhook('secret', {
          event: 'payment.paid',
          resource: { reference: 'unknown-ref' },
        }),
      ).resolves.toEqual({ ok: true });

      mockPurchases.settle.mockRejectedValueOnce(
        new ConflictException('Compra não está pendente.'),
      );
      await expect(
        controller.webhook('secret', {
          event: 'payment.paid',
          resource: { reference: 'reversed-ref' },
        }),
      ).resolves.toEqual({ ok: true });

      mockPurchases.reverse.mockRejectedValueOnce(
        new NotFoundException('Compra não encontrada.'),
      );
      await expect(
        controller.webhook('secret', {
          event: 'payment.reversed',
          resource: { reference: 'unknown-rev' },
        }),
      ).resolves.toEqual({ ok: true });
    });

    it('propagates BadRequestException when gateway has not confirmed payment yet', async () => {
      mockPurchases.settle.mockRejectedValueOnce(
        new BadRequestException('Pagamento ainda não confirmado.'),
      );
      await expect(
        controller.webhook('secret', {
          event: 'payment.paid',
          resource: { reference: 'unconfirmed-ref' },
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
