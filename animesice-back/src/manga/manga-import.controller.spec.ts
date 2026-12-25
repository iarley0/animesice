import { Response } from 'express';
import {
  MangaImportAvailabilityDto,
  MangaImportCreateDto,
  MangaImportPatchDto,
} from './manga-import.dto';
import { MangaImportController } from './manga-import.controller';
import { MangaImportService } from './manga-import.service';

function makeResponse() {
  return { setHeader: jest.fn() } as unknown as Response;
}

describe('MangaImportController', () => {
  const imports = {
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    setAvailability: jest.fn(),
    run: jest.fn(),
    remove: jest.fn(),
  };
  const controller = new MangaImportController(
    imports as unknown as MangaImportService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('lista com cache privado', () => {
    const response = makeResponse();
    imports.list.mockReturnValue([{ id: 'imp-1' }]);
    expect(controller.list(response)).toEqual([{ id: 'imp-1' }]);
    expect(response.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store',
    );
  });

  it('cria, atualiza, altera disponibilidade, executa e remove', () => {
    const create = { slug: 'parte-2' } as MangaImportCreateDto;
    const patch = { title: 'Parte 2' } as MangaImportPatchDto;
    const availability = { enabled: false } as MangaImportAvailabilityDto;

    void controller.create(create);
    void controller.update('imp-1', patch);
    void controller.availability('imp-1', availability);
    void controller.run('imp-1');
    void controller.remove('imp-1');

    expect(imports.create).toHaveBeenCalledWith(create);
    expect(imports.update).toHaveBeenCalledWith('imp-1', patch);
    expect(imports.setAvailability).toHaveBeenCalledWith('imp-1', availability);
    expect(imports.run).toHaveBeenCalledWith('imp-1');
    expect(imports.remove).toHaveBeenCalledWith('imp-1');
  });
});
