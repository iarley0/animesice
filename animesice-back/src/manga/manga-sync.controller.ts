import {
  Body,
  Controller,
  Get,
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
import { MangaSyncService } from './manga-sync.service';
import { MangaSyncRunDto, MangaSyncSettingsDto } from './manga-sync.dto';

const strict = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('admin/mangas/sync')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class MangaSyncController {
  constructor(private readonly sync: MangaSyncService) {}

  @Get('settings')
  async getSettings(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'private, no-store');
    return this.sync.status();
  }

  @Patch('settings')
  @Audit('UPDATE_SETTINGS', 'MangaSync')
  @UsePipes(strict)
  async patchSettings(
    @Body() body: MangaSyncSettingsDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'private, no-store');
    return this.sync.updateSettings(body);
  }

  @Post('run')
  @Audit('RUN', 'MangaSync')
  @UsePipes(strict)
  async run(
    @Body() _body: MangaSyncRunDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'private, no-store');
    return this.sync.execute('manual');
  }
}
