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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '@/auth/optional-jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import { Public } from '@/auth/decorators/public.decorator';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import {
  AdminGrantVipDto,
  AdminRevokeVipDto,
  CreateVipCheckoutDto,
  ListAdminVipOrdersQueryDto,
  ListAdminVipSubscribersQueryDto,
  UpdateVipConfigDto,
  UpdateVipCosmeticsDto,
  UpdateVipPackageDto,
} from './dto/vip.dto';
import { type LivePixVipWebhookPayload, VipService } from './vip.service';

@ApiTags('vip')
@Controller('vip')
export class VipController {
  constructor(private readonly vipService: VipService) {}

  @Public()
  @Get('adblock-config')
  getAdblockConfig() {
    return this.vipService.getAdblockPublicConfig();
  }

  @Get('public')
  @UseGuards(OptionalJwtAuthGuard)
  getPublicData(@Req() req: Partial<AuthenticatedRequest>) {
    return this.vipService.getPublicData(req.user?.id);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  createCheckout(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateVipCheckoutDto,
  ) {
    return this.vipService.createCheckout(req.user.id, dto);
  }

  @Get('orders/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  getOrderStatus(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.vipService.getOrderStatus(req.user.id, id);
  }

  @Patch('cosmetics')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  updateCosmetics(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateVipCosmeticsDto,
  ) {
    return this.vipService.updateCosmetics(req.user.id, dto);
  }

  @Public()
  @UseGuards(LivePixWebhookGuard)
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  webhook(
    @Headers('x-livepix-webhook-secret') secret: string | undefined,
    @Body() body: LivePixVipWebhookPayload,
  ) {
    return this.vipService.handleWebhook(secret, body);
  }

  // ── Admin ──────────────────────────────────────────────────────────

  @Get('admin/summary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @ApiBearerAuth('JWT-auth')
  getAdminSummary() {
    return this.vipService.getAdminSummary();
  }

  @Patch('admin/config')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('UPDATE_VIP_CONFIG', 'VipConfig')
  @ApiBearerAuth('JWT-auth')
  updateAdminConfig(@Body() dto: UpdateVipConfigDto) {
    return this.vipService.updateAdminConfig(dto);
  }

  @Patch('admin/packages/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('UPDATE_VIP_PACKAGE', 'VipPackage')
  @ApiBearerAuth('JWT-auth')
  updatePackage(@Param('id') id: string, @Body() dto: UpdateVipPackageDto) {
    return this.vipService.updatePackage(id, dto);
  }

  @Get('admin/orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @ApiBearerAuth('JWT-auth')
  listAdminOrders(@Query() query: ListAdminVipOrdersQueryDto) {
    return this.vipService.listAdminOrders(query);
  }

  @Get('admin/subscribers')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @ApiBearerAuth('JWT-auth')
  listAdminSubscribers(@Query() query: ListAdminVipSubscribersQueryDto) {
    return this.vipService.listAdminSubscribers(query);
  }

  @Post('admin/grant')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('GRANT_VIP', 'User')
  @ApiBearerAuth('JWT-auth')
  grantVip(@Body() dto: AdminGrantVipDto) {
    return this.vipService.grantVip(dto);
  }

  @Post('admin/revoke')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('REVOKE_VIP', 'User')
  @ApiBearerAuth('JWT-auth')
  revokeVip(@Body() dto: AdminRevokeVipDto) {
    return this.vipService.revokeVip(dto);
  }
}
