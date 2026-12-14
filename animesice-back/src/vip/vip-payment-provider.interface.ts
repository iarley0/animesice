import { Injectable } from '@nestjs/common';
import { LivePixService } from '@/billing/livepix.service';

export const VIP_PAYMENT_PROVIDER = Symbol('VIP_PAYMENT_PROVIDER');

export interface VipCheckoutCharge {
  reference: string;
  checkoutUrl: string;
}

export interface VipPaymentProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  createCheckout(
    amountCents: number,
    redirectUrl: string,
  ): Promise<VipCheckoutCharge>;
  isPaid(reference: string, minAmountCents: number): Promise<boolean>;
}

@Injectable()
export class LivePixVipPaymentProvider implements VipPaymentProvider {
  readonly providerName = 'livepix';

  constructor(private readonly livepix: LivePixService) {}

  isConfigured(): boolean {
    return this.livepix.isConfigured();
  }

  createCheckout(
    amountCents: number,
    redirectUrl: string,
  ): Promise<VipCheckoutCharge> {
    return this.livepix.createPaymentCharge(amountCents, redirectUrl);
  }

  isPaid(reference: string, minAmountCents: number): Promise<boolean> {
    return this.livepix.isPaid(reference, minAmountCents);
  }
}
