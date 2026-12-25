import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
import {
  MangaImportAvailabilityDto,
  MangaImportCreateDto,
  MangaImportPatchDto,
} from './manga-import.dto';
import { MangaImportService } from './manga-import.service';

const strict = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('admin/mangas/imports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class MangaImportController {
  constructor(private readonly imports: MangaImportService) {}

  @Get()
  list(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'private, no-store');
    return this.imports.list();
  }

  @Post()
  @Audit('CREATE', 'MangaImportSource')
  @UsePipes(strict)
  create(@Body() body: MangaImportCreateDto) {
    return this.imports.create(body);
  }

  @Patch(':id')
  @Audit('UPDATE', 'MangaImportSource')
  @UsePipes(strict)
  update(@Param('id') id: string, @Body() body: MangaImportPatchDto) {
    return this.imports.update(id, body);
  }

  @Patch(':id/availability')
  @Audit('UPDATE_AVAILABILITY', 'MangaImportSource')
  @UsePipes(strict)
  availability(
    @Param('id') id: string,
    @Body() body: MangaImportAvailabilityDto,
  ) {
    return this.imports.setAvailability(id, body);
  }

  @Post(':id/run')
  @Audit('RUN', 'MangaImportSource')
  run(@Param('id') id: string) {
    return this.imports.run(id);
  }

  @Delete(':id')
  @Audit('DELETE', 'MangaImportSource')
  @UsePipes(strict)
  remove(@Param('id') id: string) {
    return this.imports.remove(id);
  }
}
