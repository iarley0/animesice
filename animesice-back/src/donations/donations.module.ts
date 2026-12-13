import { Module } from '@nestjs/common';
import { BillingModule } from '@/billing/billing.module';
import { DonationsController } from './donations.controller';
import { DonationsService } from './donations.service';
@Module({
  imports: [BillingModule],
  controllers: [DonationsController],
  providers: [DonationsService],
})
export class DonationsModule {}
