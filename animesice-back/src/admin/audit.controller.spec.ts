import { Test } from '@nestjs/testing';
import { AuditController } from '@/admin/audit.controller';
import { AuditService } from '@/common/services/audit.service';

describe('AuditController', () => {
  let controller: AuditController;
  const auditService = {
    getSensitiveDataAccess: jest.fn(),
    getMutationLogs: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    auditService.getSensitiveDataAccess.mockResolvedValue([]);
    auditService.getMutationLogs.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      controllers: [AuditController],
      providers: [{ provide: AuditService, useValue: auditService }],
    }).compile();
    controller = moduleRef.get(AuditController);
  });

  it('usa valores padrão (resourceType User, 7 dias) quando nada é informado', async () => {
    await controller.getSensitiveDataAccess();

    expect(auditService.getSensitiveDataAccess).toHaveBeenCalledWith('User', 7);
  });

  it('passa resourceType e dias informados', async () => {
    await controller.getSensitiveDataAccess('Comment', '30');

    expect(auditService.getSensitiveDataAccess).toHaveBeenCalledWith(
      'Comment',
      30,
    );
  });

  it('limita dias a 90', async () => {
    await controller.getSensitiveDataAccess('User', '500');

    expect(auditService.getSensitiveDataAccess).toHaveBeenCalledWith(
      'User',
      90,
    );
  });

  it('usa 7 dias quando o valor informado é inválido', async () => {
    await controller.getSensitiveDataAccess('User', 'abc');

    expect(auditService.getSensitiveDataAccess).toHaveBeenCalledWith('User', 7);
  });

  it('retorna os logs retornados pelo serviço', async () => {
    const logs = [{ id: 'log-1' }];
    auditService.getSensitiveDataAccess.mockResolvedValue(logs);

    await expect(
      controller.getSensitiveDataAccess('User', '7'),
    ).resolves.toEqual(logs);
  });

  it('suporta limit/cursor e sinaliza truncamento via headers em sensitive-access e mutations', async () => {
    const res = { setHeader: jest.fn() } as never;
    const logs = [{ id: 'log-1' }, { id: 'log-2' }];
    auditService.getSensitiveDataAccess.mockResolvedValue(logs);
    auditService.getMutationLogs.mockResolvedValue(logs);

    await controller.getSensitiveDataAccess(
      'User',
      '15',
      '2',
      'prev-cursor',
      res,
    );
    expect(auditService.getSensitiveDataAccess).toHaveBeenCalledWith(
      'User',
      15,
      { limit: 2, cursor: 'prev-cursor' },
    );
    expect((res as { setHeader: jest.Mock }).setHeader).toHaveBeenCalledWith(
      'X-Audit-Truncated',
      'true',
    );
    expect((res as { setHeader: jest.Mock }).setHeader).toHaveBeenCalledWith(
      'X-Next-Cursor',
      'log-2',
    );

    await controller.getMutationLogs('30');
    expect(auditService.getMutationLogs).toHaveBeenCalledWith(30);

    await controller.getMutationLogs('10', '2', 'mut-cursor', res);
    expect(auditService.getMutationLogs).toHaveBeenCalledWith(10, {
      limit: 2,
      cursor: 'mut-cursor',
    });
  });
});
