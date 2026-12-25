import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ROLES_KEY } from '@/auth/roles.decorators';
import { AUDIT_KEY } from '@/auth/decorators/audit.decorator';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import {
  DEFAULT_ARCHIVE_SOURCE_LABEL,
  DEFAULT_ARCHIVE_SUBTITLE,
  deriveArchiveComicUrls,
  isValidArchiveIdentifier,
  serializeArchiveComic,
} from './archive-comic.utils';
import {
  ArchiveComicCreateDto,
  ArchiveComicPatchDto,
} from './archive-comic.dto';
import { ArchiveComicService } from './archive-comic.service';
import {
  ArchiveComicAdminController,
  ArchiveComicController,
} from './archive-comic.controller';

const strictPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

const baseRow = {
  id: 'uuid-1',
  identifier: 'ordem-paranormal-o-segredo-na-floresta-parte-1',
  title: 'Ordem Paranormal: Parte 1',
  subtitle: 'HQ externa via Internet Archive',
  synopsis: 'Leitura via visualizador oficial.',
  sourceLabel: 'Internet Archive',
  enabled: true,
  sort: 0,
  createdAt: new Date('2026-12-24T00:00:00.000Z'),
  updatedAt: new Date('2026-12-24T00:00:00.000Z'),
};

describe('ArchiveComic utils', () => {
  it('accepts valid identifiers and rejects traversal/invalid characters', () => {
    expect(
      isValidArchiveIdentifier(
        'ordem-paranormal-o-segredo-na-floresta-parte-1',
      ),
    ).toBe(true);
    expect(isValidArchiveIdentifier('HQ_2026.vol-1')).toBe(true);
    expect(isValidArchiveIdentifier('')).toBe(false);
    expect(isValidArchiveIdentifier('../secret')).toBe(false);
    expect(isValidArchiveIdentifier('foo..bar')).toBe(false);
    expect(isValidArchiveIdentifier('foo/bar')).toBe(false);
    expect(isValidArchiveIdentifier('https://evil.example/embed')).toBe(false);
    expect(isValidArchiveIdentifier('-leading-dash')).toBe(false);
  });

  it('derives official archive.org URLs on the server', () => {
    const urls = deriveArchiveComicUrls('sample-item-1');
    expect(urls.detailsUrl).toBe(
      'https://archive.org/details/sample-item-1/page/n1/mode/2up',
    );
    expect(urls.embedUrl).toBe(
      'https://archive.org/embed/sample-item-1#page/n1/mode/2up',
    );
    const serialized = serializeArchiveComic(baseRow);
    expect(serialized.embedUrl).toContain(
      'https://archive.org/embed/ordem-paranormal-o-segredo-na-floresta-parte-1',
    );
  });
});

describe('ArchiveComic DTO validation', () => {
  it('rejects arbitrary embedUrl and detailsUrl fields', async () => {
    await expect(
      strictPipe.transform(
        {
          identifier: 'valid-item',
          title: 'Title',
          synopsis: 'Synopsis',
          embedUrl: 'https://evil.example/embed',
        },
        { type: 'body', metatype: ArchiveComicCreateDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      strictPipe.transform(
        {
          title: 'Updated',
          detailsUrl: 'https://evil.example/details',
        },
        { type: 'body', metatype: ArchiveComicPatchDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('accepts empty optional subtitle/sourceLabel on PATCH and resets to defaults', async () => {
    const transformed = await strictPipe.transform(
      { subtitle: '   ', sourceLabel: '' },
      { type: 'body', metatype: ArchiveComicPatchDto },
    );
    const prisma = {
      archiveComic: {
        update: jest.fn().mockResolvedValue(baseRow),
      },
    };
    const svc = new ArchiveComicService(prisma as never);
    await svc.update(baseRow.identifier, transformed as ArchiveComicPatchDto);
    expect(prisma.archiveComic.update).toHaveBeenCalledWith({
      where: { identifier: baseRow.identifier },
      data: {
        subtitle: DEFAULT_ARCHIVE_SUBTITLE,
        sourceLabel: DEFAULT_ARCHIVE_SOURCE_LABEL,
      },
    });
  });

  it('rejects invalid identifier format', async () => {
    await expect(
      strictPipe.transform(
        {
          identifier: 'https://archive.org/embed/foo',
          title: 'Title',
          synopsis: 'Synopsis',
        },
        { type: 'body', metatype: ArchiveComicCreateDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('ArchiveComicController handlers', () => {
  it('delegates public and admin requests and disables admin caching', () => {
    const svc = {
      listPublic: jest.fn().mockReturnValue('public list'),
      findPublic: jest.fn().mockReturnValue('public detail'),
      listAdmin: jest.fn().mockReturnValue('admin list'),
      create: jest.fn().mockReturnValue('created'),
      update: jest.fn().mockReturnValue('updated'),
      setAvailability: jest.fn().mockReturnValue('availability updated'),
      remove: jest.fn().mockReturnValue('removed'),
    };
    const controller = new ArchiveComicController(svc as never);
    const admin = new ArchiveComicAdminController(svc as never);
    const response = { setHeader: jest.fn() };

    expect(controller.list({ q: 'ordem' })).toBe('public list');
    expect(controller.detail('comic-1')).toBe('public detail');
    expect(admin.list(response as never)).toBe('admin list');
    expect(
      admin.create({
        identifier: 'comic-1',
        title: 'Comic',
        synopsis: 'Summary',
      }),
    ).toBe('created');
    expect(admin.patch('comic-1', { title: 'Updated' })).toBe('updated');
    expect(admin.availability('comic-1', { enabled: false })).toBe(
      'availability updated',
    );
    expect(admin.remove('comic-1')).toBe('removed');
    expect(response.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'private, no-store',
    );
    expect(svc.listPublic).toHaveBeenCalledWith('ordem');
    expect(svc.findPublic).toHaveBeenCalledWith('comic-1');
    expect(svc.create).toHaveBeenCalledWith({
      identifier: 'comic-1',
      title: 'Comic',
      synopsis: 'Summary',
    });
    expect(svc.update).toHaveBeenCalledWith('comic-1', { title: 'Updated' });
    expect(svc.setAvailability).toHaveBeenCalledWith('comic-1', false);
    expect(svc.remove).toHaveBeenCalledWith('comic-1');
  });
});

describe('ArchiveComicAdminController security metadata', () => {
  it('protects admin routes with JwtAuthGuard, RolesGuard and ADMIN/SUPERADMIN', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      ArchiveComicAdminController,
    );
    const roles = Reflect.getMetadata(ROLES_KEY, ArchiveComicAdminController);
    expect(guards).toEqual([JwtAuthGuard, RolesGuard]);
    expect(roles).toEqual(['ADMIN', 'SUPERADMIN']);
  });

  it('declares audit metadata on mutating endpoints', () => {
    expect(
      Reflect.getMetadata(
        AUDIT_KEY,
        ArchiveComicAdminController.prototype.create,
      ),
    ).toEqual({ action: 'CREATE', resourceType: 'ArchiveComic' });
    expect(
      Reflect.getMetadata(
        AUDIT_KEY,
        ArchiveComicAdminController.prototype.patch,
      ),
    ).toEqual({ action: 'UPDATE', resourceType: 'ArchiveComic' });
    expect(
      Reflect.getMetadata(
        AUDIT_KEY,
        ArchiveComicAdminController.prototype.availability,
      ),
    ).toEqual({ action: 'UPDATE_AVAILABILITY', resourceType: 'ArchiveComic' });
    expect(
      Reflect.getMetadata(
        AUDIT_KEY,
        ArchiveComicAdminController.prototype.remove,
      ),
    ).toEqual({ action: 'DELETE', resourceType: 'ArchiveComic' });
  });
});

describe('ArchiveComicService', () => {
  const makePrisma = () => ({
    archiveComic: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
  });

  it('includes disabled records in the admin list', async () => {
    const prisma = makePrisma();
    const disabledRow = { ...baseRow, enabled: false };
    prisma.archiveComic.findMany.mockResolvedValue([disabledRow]);
    const svc = new ArchiveComicService(prisma as never);

    await expect(svc.listAdmin()).resolves.toEqual([
      serializeArchiveComic(disabledRow),
    ]);
    expect(prisma.archiveComic.findMany).toHaveBeenCalledWith({
      orderBy: [{ sort: 'asc' }, { updatedAt: 'desc' }],
    });
  });

  it('filters public list to enabled records only', async () => {
    const prisma = makePrisma();
    prisma.archiveComic.findMany.mockResolvedValue([baseRow]);
    const svc = new ArchiveComicService(prisma as never);
    const items = await svc.listPublic('ordem');
    expect(prisma.archiveComic.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ enabled: true }),
      }),
    );
    expect(items[0]?.embedUrl).toBe(
      `https://archive.org/embed/${baseRow.identifier}#page/n1/mode/2up`,
    );
  });

  it('returns NotFoundException for disabled or invalid identifier in public detail', async () => {
    const prisma = makePrisma();
    prisma.archiveComic.findFirst.mockResolvedValue(null);
    const svc = new ArchiveComicService(prisma as never);
    await expect(svc.findPublic('../bad')).rejects.toThrow(NotFoundException);
    await expect(svc.findPublic('missing-item')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('maps duplicate identifier error to ConflictException', async () => {
    const prisma = makePrisma();
    prisma.archiveComic.create.mockRejectedValue({ code: 'P2002' });
    const svc = new ArchiveComicService(prisma as never);
    await expect(
      svc.create({
        identifier: baseRow.identifier,
        title: baseRow.title,
        synopsis: baseRow.synopsis,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws BadRequestException on empty update and NotFoundException when missing', async () => {
    const prisma = makePrisma();
    prisma.archiveComic.update.mockRejectedValue({ code: 'P2025' });
    const svc = new ArchiveComicService(prisma as never);
    await expect(svc.update(baseRow.identifier, {})).rejects.toThrow(
      BadRequestException,
    );
    await expect(svc.update('missing-item', { title: 'New' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(svc.setAvailability('missing-item', false)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('removes existing record and throws NotFoundException when missing', async () => {
    const prisma = makePrisma();
    prisma.archiveComic.deleteMany.mockResolvedValueOnce({ count: 1 });
    prisma.archiveComic.deleteMany.mockResolvedValueOnce({ count: 0 });
    const svc = new ArchiveComicService(prisma as never);
    await expect(svc.remove(baseRow.identifier)).resolves.toEqual({
      identifier: baseRow.identifier,
      deleted: true,
    });
    await expect(svc.remove('missing-item')).rejects.toThrow(NotFoundException);
  });
});
