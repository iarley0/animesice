import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const TOKEN_URL = 'https://oauth.livepix.gg/oauth2/token';
const API_URL = 'https://api.livepix.gg';

interface TokenResponse {
  access_token: string;
  expires_in: number;
}

interface CreateMessageResponse {
  data: { reference: string; redirectUrl: string };
}

interface PaymentRecord {
  reference?: string;
  amount?: number;
  currency?: string;
}

export interface LivePixCheckout {
  reference: string;
  checkoutUrl: string;
}

@Injectable()
export class LivePixService {
  private readonly logger = new Logger(LivePixService.name);
  private token: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.config.get<string>('LIVEPIX_CLIENT_ID') &&
      this.config.get<string>('LIVEPIX_CLIENT_SECRET'),
    );
  }

  async createBypassCharge(
    _username: string,
    amountCents: number,
    redirectUrl: string,
  ): Promise<LivePixCheckout> {
    const token = await this.accessToken();
    const data = await this.request<CreateMessageResponse>(
      `${API_URL}/v2/payments`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountCents,
          currency: 'BRL',
          redirectUrl,
        }),
      },
    );
    const reference = data?.data?.reference;
    const checkoutUrl = data?.data?.redirectUrl;
    if (
      typeof reference !== 'string' ||
      reference.trim() === '' ||
      typeof checkoutUrl !== 'string' ||
      !URL.canParse(checkoutUrl) ||
      new URL(checkoutUrl).protocol !== 'https:'
    ) {
      throw new ServiceUnavailableException('Resposta inválida do LivePix.');
    }
    return { reference, checkoutUrl };
  }

  async createPaymentCharge(
    amountCents: number,
    redirectUrl: string,
  ): Promise<LivePixCheckout> {
    return this.createBypassCharge('', amountCents, redirectUrl);
  }

  async isPaid(reference: string, minAmountCents: number): Promise<boolean> {
    const token = await this.accessToken();
    const url = new URL(`${API_URL}/v2/payments`);
    url.searchParams.set('reference', reference);
    url.searchParams.set('currency', 'BRL');
    url.searchParams.set('limit', '5');
    const response = await this.request<{ data: PaymentRecord[] }>(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!Array.isArray(response?.data)) {
      throw new ServiceUnavailableException('Resposta inválida do LivePix.');
    }
    return response.data.some(
      (payment) =>
        payment?.reference === reference &&
        payment.currency === 'BRL' &&
        Number.isSafeInteger(payment.amount) &&
        (payment.amount ?? 0) >= minAmountCents,
    );
  }

  private async accessToken(): Promise<string> {
    if (this.token !== null && Date.now() < this.tokenExpiresAt - 60_000) {
      return this.token;
    }
    const clientId = this.config.get<string>('LIVEPIX_CLIENT_ID');
    const clientSecret = this.config.get<string>('LIVEPIX_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException(
        'Pagamento indisponível no momento. Tente novamente.',
      );
    }
    const data = await this.request<TokenResponse>(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
        scope: 'payments:write payments:read',
      }),
    });
    if (
      typeof data?.access_token !== 'string' ||
      !data.access_token ||
      !Number.isFinite(data.expires_in) ||
      data.expires_in <= 0
    ) {
      throw new ServiceUnavailableException('Resposta inválida do LivePix.');
    }
    this.token = data.access_token;
    this.tokenExpiresAt = Date.now() + data.expires_in * 1000;
    return this.token;
  }

  private async request<T>(url: string | URL, init: RequestInit): Promise<T> {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    } catch (error) {
      this.logger.warn(
        `LivePix ${new URL(url).pathname} falhou: ${error instanceof Error ? error.name : 'erro desconhecido'}`,
      );
      throw new ServiceUnavailableException(
        'Pagamento indisponível no momento. Tente novamente.',
      );
    }
  }
}
