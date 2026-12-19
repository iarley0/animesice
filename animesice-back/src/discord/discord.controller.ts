import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { Public } from '@/auth/decorators/public.decorator';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { DiscordService } from './discord.service';

@ApiTags('discord')
@Controller('discord')
export class DiscordController {
  constructor(private readonly discord: DiscordService) {}

  @Get('oauth/url')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  getOAuthUrl(@Req() req: AuthenticatedRequest) {
    return this.discord.createOAuthUrl(req.user.id);
  }

  @Public()
  @Get('oauth/callback')
  async oauthCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const redirectUrl = await this.discord.handleOAuthCallback(
      code,
      state,
      error,
    );
    res.redirect(302, redirectUrl);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  getStatus(@Req() req: AuthenticatedRequest) {
    return this.discord.getStatus(req.user.id);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  async syncRole(@Req() req: AuthenticatedRequest) {
    await this.discord.syncUserRole(req.user.id);
    return this.discord.getStatus(req.user.id);
  }

  @Delete('link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  unlink(@Req() req: AuthenticatedRequest) {
    return this.discord.unlinkDiscord(req.user.id);
  }
}
