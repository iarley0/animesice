import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import { AffiliatesService } from './affiliates.service';
import {
  AdminAffiliateListQueryDto,
  CreateAffiliateOfferDto,
  PublicAffiliateQueryDto,
  UpdateAffiliateOfferDto,
} from './dto/affiliates.dto';

@Controller('affiliates')
export class AffiliatesController {
  constructor(private readonly service: AffiliatesService) {}

  @Get()
  getPublic(@Query() query: PublicAffiliateQueryDto) {
    return this.service.getPublicOffers(query);
  }

  @Post(':id/click')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async trackClick(@Param('id') id: string): Promise<void> {
    await this.service.trackClick(id);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  listAdmin(@Query() query: AdminAffiliateListQueryDto) {
    return this.service.listAdmin(query);
  }

  @Get('admin/stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  getStats() {
    return this.service.getAdminStats();
  }

  @Post('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('CREATE_AFFILIATE_OFFER', 'AffiliateOffer')
  create(@Body() dto: CreateAffiliateOfferDto) {
    return this.service.create(dto);
  }

  @Patch('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('UPDATE_AFFILIATE_OFFER', 'AffiliateOffer')
  update(@Param('id') id: string, @Body() dto: UpdateAffiliateOfferDto) {
    return this.service.update(id, dto);
  }

  @Delete('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('DELETE_AFFILIATE_OFFER', 'AffiliateOffer')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
