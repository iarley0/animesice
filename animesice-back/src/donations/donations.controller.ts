import { LivePixWebhookGuard } from '@/billing/livepix-webhook.guard';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { DonationsService } from './donations.service';
import { OptionalJwtAuthGuard } from '@/auth/optional-jwt-auth.guard';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import {
  CreateDonationCheckoutDto,
  ListAdminDonationsQueryDto,
  ModerateDonationDto,
  UpdateDonationConfigDto,
} from './dto/donations.dto';
type AuthRequest = Request & { user?: { id: string } };
@Controller('donations')
export class DonationsController {
  constructor(private readonly service: DonationsService) {}
  private resolveSubjectKey(
    req: AuthRequest,
    res: Response | undefined,
    allowSetCookie: boolean,
  ): string {
    if (req.user?.id) return `user:${req.user.id}`;
    const cookie = req.cookies?.animesice_dsnooze as string | undefined;
    if (cookie) return cookie;
    const key = createHash('sha256')
      .update(req.ip ?? '')
      .digest('hex');
    if (allowSetCookie)
      res?.cookie('animesice_dsnooze', key, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 30 * 86400000,
      });
    return key;
  }
  @Get('config') getConfig() {
    return this.service.getPublicConfig();
  }
  @Get('modal') @UseGuards(OptionalJwtAuthGuard) modal(
    @Req() req: AuthRequest,
  ) {
    return this.service.getModalData(
      req.user?.id,
      this.resolveSubjectKey(req, undefined, false),
    );
  }
  @Get('overview') @UseGuards(OptionalJwtAuthGuard) overview(
    @Req() req: AuthRequest,
  ) {
    return this.service.getOverview(req.user?.id);
  }
  @Post('snooze')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  snooze(@Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    return this.service.applySnooze(this.resolveSubjectKey(req, res, true));
  }
  @Post('checkout') @UseGuards(JwtAuthGuard) checkout(
    @Req() req: AuthRequest,
    @Body() dto: CreateDonationCheckoutDto,
  ) {
    return this.service.createCheckout(req.user!.id, dto);
  }
  @Get('tx/:id') @UseGuards(JwtAuthGuard) tx(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ) {
    return this.service.getTransactionStatus(req.user!.id, id);
  }
  @UseGuards(LivePixWebhookGuard)
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  webhook(
    @Headers('x-livepix-webhook-secret') secret: string | undefined,
    @Body() body: { reference?: string; event?: string },
  ) {
    return this.service.handleWebhook(secret, body);
  }
  @Get('admin/summary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  summary() {
    return this.service.getAdminSummary();
  }
  @Get('admin/config')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  adminConfig() {
    return this.service.getAdminConfig();
  }
  @Patch('admin/config')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('UPDATE_DONATION_CONFIG', 'DonationConfig')
  updateConfig(@Body() dto: UpdateDonationConfigDto) {
    return this.service.updateAdminConfig(dto);
  }
  @Get('admin/list')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  list(@Query() q: ListAdminDonationsQueryDto) {
    return this.service.listAdminDonations(q);
  }
  @Patch('admin/:id/moderation')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('MODERATE_DONATION', 'Donation')
  moderate(@Param('id') id: string, @Body() dto: ModerateDonationDto) {
    return this.service.moderateDonation(id, dto);
  }
}
