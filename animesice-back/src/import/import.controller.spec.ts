import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { ImportController } from './import.controller';
import type { ImportService } from './import.service';

describe('ImportController', () => {
  const req = { user: { id: 'u1' } } as AuthenticatedRequest;

  it('delegates importList to ImportService', async () => {
    const svc = {
      importFromRequest: jest.fn().mockResolvedValue({ imported: 1 }),
      importFromFile: jest.fn(),
    } as unknown as ImportService;
    const ctrl = new ImportController(svc);

    const res = await ctrl.importList(req, {
      source: 'mal',
      destination: 'favorites',
      xml: '<myanimelist></myanimelist>',
    });
    expect(res).toEqual({ imported: 1 });
    expect(svc.importFromRequest).toHaveBeenCalledWith('u1', {
      source: 'mal',
      destination: 'favorites',
      xml: '<myanimelist></myanimelist>',
    });
  });

  it('delegates importUpload and rejects missing/empty file', async () => {
    const svc = {
      importFromRequest: jest.fn(),
      importFromFile: jest.fn().mockResolvedValue({ imported: 2 }),
    } as unknown as ImportService;
    const ctrl = new ImportController(svc);

    expect(() =>
      ctrl.importUpload(req, { source: 'mal', destination: 'favorites' }),
    ).toThrow(BadRequestException);

    expect(() =>
      ctrl.importUpload(req, { source: 'mal', destination: 'favorites' }, {
        buffer: Buffer.alloc(0),
      } as Express.Multer.File),
    ).toThrow(BadRequestException);

    const buf = Buffer.from('<myanimelist></myanimelist>');
    const res = await ctrl.importUpload(
      req,
      { source: 'mal', destination: 'community-list', listSlug: 'my-list' },
      { buffer: buf } as Express.Multer.File,
    );
    expect(res).toEqual({ imported: 2 });
    expect(svc.importFromFile).toHaveBeenCalledWith(
      'u1',
      'mal',
      'community-list',
      'my-list',
      buf,
    );
  });
});
