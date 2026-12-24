import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import { AvailabilityDto } from './manga.dto';
import {
  ArchiveComicCreateDto,
  ArchiveComicPatchDto,
  ArchiveComicQueryDto,
} from './archive-comic.dto';
import { ArchiveComicService } from './archive-comic.service';

const strict = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('mangas/archive')
export class ArchiveComicController {
  constructor(private readonly svc: ArchiveComicService) {}

  @Get()
  @UsePipes(strict)
  list(@Query() q: ArchiveComicQueryDto) {
    return this.svc.listPublic(q.q);
  }

  @Get(':identifier')
  detail(@Param('identifier') identifier: string) {
    return this.svc.findPublic(identifier);
  }
}

@Controller('admin/mangas/archive')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class ArchiveComicAdminController {
  constructor(private readonly svc: ArchiveComicService) {}

  @Get()
  list(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');
    return this.svc.listAdmin();
  }

  @Post()
  @Audit('CREATE', 'ArchiveComic')
  @UsePipes(strict)
  create(@Body() body: ArchiveComicCreateDto) {
    return this.svc.create(body);
  }

  @Patch(':identifier')
  @Audit('UPDATE', 'ArchiveComic')
  @UsePipes(strict)
  patch(
    @Param('identifier') identifier: string,
    @Body() body: ArchiveComicPatchDto,
  ) {
    return this.svc.update(identifier, body);
  }

  @Patch(':identifier/availability')
  @Audit('UPDATE_AVAILABILITY', 'ArchiveComic')
  @UsePipes(strict)
  availability(
    @Param('identifier') identifier: string,
    @Body() body: AvailabilityDto,
  ) {
    return this.svc.setAvailability(identifier, body.enabled);
  }

  @Delete(':identifier')
  @Audit('DELETE', 'ArchiveComic')
  @HttpCode(200)
  remove(@Param('identifier') identifier: string) {
    return this.svc.remove(identifier);
  }
}
