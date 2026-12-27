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
}

@Controller('admin/affiliates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class AdminAffiliatesController {
  constructor(private readonly service: AffiliatesService) {}

  @Get()
  listAdmin(@Query() query: AdminAffiliateListQueryDto) {
    return this.service.listAdmin(query);
  }

  @Get('stats')
  getStats() {
    return this.service.getAdminStats();
  }

  @Post()
  @Audit('CREATE_AFFILIATE_OFFER', 'AffiliateOffer')
  create(@Body() dto: CreateAffiliateOfferDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Audit('UPDATE_AFFILIATE_OFFER', 'AffiliateOffer')
  update(@Param('id') id: string, @Body() dto: UpdateAffiliateOfferDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Audit('DELETE_AFFILIATE_OFFER', 'AffiliateOffer')
  async remove(@Param('id') id: string): Promise<void> {
    await this.service.remove(id);
  }
}
