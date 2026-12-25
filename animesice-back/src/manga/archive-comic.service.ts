import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type {
  ArchiveComicCreateDto,
  ArchiveComicPatchDto,
} from './archive-comic.dto';
import {
  DEFAULT_ARCHIVE_SOURCE_LABEL,
  DEFAULT_ARCHIVE_SUBTITLE,
  isValidArchiveIdentifier,
  serializeArchiveComic,
  type SerializedArchiveComic,
} from './archive-comic.utils';

@Injectable()
export class ArchiveComicService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic(query?: string): Promise<SerializedArchiveComic[]> {
    const q = query?.trim();
    const rows = await this.prisma.archiveComic.findMany({
      where: {
        enabled: true,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { subtitle: { contains: q, mode: 'insensitive' } },
                { sourceLabel: { contains: q, mode: 'insensitive' } },
                { identifier: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ sort: 'asc' }, { updatedAt: 'desc' }],
    });
    return rows.map(serializeArchiveComic);
  }

  async findPublic(identifier: string): Promise<SerializedArchiveComic> {
    if (!isValidArchiveIdentifier(identifier)) {
      throw new NotFoundException('HQ externa não encontrada');
    }
    const row = await this.prisma.archiveComic.findFirst({
      where: { identifier, enabled: true },
    });
    if (!row) {
      throw new NotFoundException('HQ externa não encontrada');
    }
    return serializeArchiveComic(row);
  }

  async listAdmin(): Promise<SerializedArchiveComic[]> {
    const rows = await this.prisma.archiveComic.findMany({
      orderBy: [{ sort: 'asc' }, { updatedAt: 'desc' }],
    });
    return rows.map(serializeArchiveComic);
  }

  async create(dto: ArchiveComicCreateDto): Promise<SerializedArchiveComic> {
    const identifier = dto.identifier.trim();
    if (!isValidArchiveIdentifier(identifier)) {
      throw new BadRequestException('Identifier do Internet Archive inválido');
    }
    try {
      const row = await this.prisma.archiveComic.create({
        data: {
          identifier,
          title: dto.title.trim(),
          subtitle: dto.subtitle?.trim() || DEFAULT_ARCHIVE_SUBTITLE,
          synopsis: dto.synopsis.trim(),
          sourceLabel: dto.sourceLabel?.trim() || DEFAULT_ARCHIVE_SOURCE_LABEL,
          enabled: dto.enabled ?? true,
          sort: dto.sort ?? 0,
        },
      });
      return serializeArchiveComic(row);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: string }).code === 'P2002'
      ) {
        throw new ConflictException(
          'Já existe uma obra cadastrada com este identifier',
        );
      }
      throw error;
    }
  }

  async update(
    identifier: string,
    dto: ArchiveComicPatchDto,
  ): Promise<SerializedArchiveComic> {
    if (!isValidArchiveIdentifier(identifier)) {
      throw new BadRequestException('Identifier do Internet Archive inválido');
    }
    const data = {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.subtitle !== undefined
        ? { subtitle: dto.subtitle.trim() || DEFAULT_ARCHIVE_SUBTITLE }
        : {}),
      ...(dto.synopsis !== undefined ? { synopsis: dto.synopsis.trim() } : {}),
      ...(dto.sourceLabel !== undefined
        ? {
            sourceLabel: dto.sourceLabel.trim() || DEFAULT_ARCHIVE_SOURCE_LABEL,
          }
        : {}),
      ...(dto.sort !== undefined ? { sort: dto.sort } : {}),
    };
    if (!Object.keys(data).length) {
      throw new BadRequestException('Atualização vazia');
    }
    try {
      const row = await this.prisma.archiveComic.update({
        where: { identifier },
        data,
      });
      return serializeArchiveComic(row);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: string }).code === 'P2025'
      ) {
        throw new NotFoundException('HQ externa não encontrada');
      }
      throw error;
    }
  }

  async setAvailability(
    identifier: string,
    enabled: boolean,
  ): Promise<SerializedArchiveComic> {
    if (!isValidArchiveIdentifier(identifier)) {
      throw new BadRequestException('Identifier do Internet Archive inválido');
    }
    try {
      const row = await this.prisma.archiveComic.update({
        where: { identifier },
        data: { enabled },
      });
      return serializeArchiveComic(row);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: string }).code === 'P2025'
      ) {
        throw new NotFoundException('HQ externa não encontrada');
      }
      throw error;
    }
  }

  async remove(
    identifier: string,
  ): Promise<{ identifier: string; deleted: boolean }> {
    if (!isValidArchiveIdentifier(identifier)) {
      throw new BadRequestException('Identifier do Internet Archive inválido');
    }
    const { count } = await this.prisma.archiveComic.deleteMany({
      where: { identifier },
    });
    if (!count) {
      throw new NotFoundException('HQ externa não encontrada');
    }
    return { identifier, deleted: true };
  }
}
