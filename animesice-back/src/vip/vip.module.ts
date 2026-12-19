import { Module } from '@nestjs/common';
import { BillingModule } from '@/billing/billing.module';
import { DiscordModule } from '@/discord/discord.module';
import { MailModule } from '@/mail/mail.module';
import { NotificationModule } from '@/notification/notification.module';
import { VipController } from './vip.controller';
import { VipService } from './vip.service';
import {
  LivePixVipPaymentProvider,
  VIP_PAYMENT_PROVIDER,
} from './vip-payment-provider.interface';

@Module({
  imports: [BillingModule, DiscordModule, NotificationModule, MailModule],
  controllers: [VipController],
  providers: [
    VipService,
    LivePixVipPaymentProvider,
    {
      provide: VIP_PAYMENT_PROVIDER,
      useExisting: LivePixVipPaymentProvider,
    },
  ],
  exports: [VipService],
})
export class VipModule {}
