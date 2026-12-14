import { Module } from '@nestjs/common';
import { BillingModule } from '@/billing/billing.module';
import { VipModule } from '@/vip/vip.module';
import { DonationsController } from './donations.controller';
import { DonationsService } from './donations.service';
@Module({
  imports: [BillingModule, VipModule],
  controllers: [DonationsController],
  providers: [DonationsService],
})
export class DonationsModule {}
