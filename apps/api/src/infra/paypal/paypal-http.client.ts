import { Injectable } from '@nestjs/common';
import {
  PaypalPermanentError,
  PaypalTransientError,
  classifyPaypalStatus,
} from './paypal-errors';
import { gatewayEnv, gatewayEnvName } from '../../shared/utils/gateway-env';

const RETRY_DELAYS_MS = [300, 900];
// Token do PayPal dura ~9h (32400s) — renova com folga de 60s antes de expirar, pra
// nunca usar um token que vence no meio de uma chamada em andamento.
const TOKEN_EXPIRY_SAFETY_MARGIN_MS = 60_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

@Injectable()
export class PaypalHttpClient {
  private cachedToken: CachedToken | null = null;

  private getConfig(): { clientId: string; clientSecret: string; baseUrl: string } {
    // Produção quando o grupo está completo; senão sandbox — ver gateway-env.ts.
    const clientId = gatewayEnv('paypal', 'PAYPAL_CLIENT_ID');
    const clientSecret = gatewayEnv('paypal', 'PAYPAL_CLIENT_SECRET');
    const baseUrl = gatewayEnv('paypal', 'PAYPAL_BASE_URL');

    if (!clientId || !clientSecret || !baseUrl) {
      throw new Error(
        `PayPal não configurado — defina ${gatewayEnvName('paypal', 'PAYPAL_CLIENT_ID')}, ${gatewayEnvName('paypal', 'PAYPAL_CLIENT_SECRET')} e ${gatewayEnvName('paypal', 'PAYPAL_BASE_URL')}.`,
      );
    }

    return { clientId, clientSecret, baseUrl };
  }

  private async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.cachedToken && this.cachedToken.expiresAt - TOKEN_EXPIRY_SAFETY_MARGIN_MS > now) {
      return this.cachedToken.accessToken;
    }

    const { clientId, clientSecret, baseUrl } = this.getConfig();
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await fetch(`${baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });

    const body = await response.json().catch(() => undefined);
    if (!response.ok) {
      throw new PaypalPermanentError(response.status, body);
    }

    this.cachedToken = {
      accessToken: body.access_token,
      expiresAt: now + body.expires_in * 1000,
    };
    return this.cachedToken.accessToken;
  }

  async request<T>(
    method: 'GET' | 'POST' | 'PATCH',
    path: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
  ): Promise<T> {
    const { baseUrl } = this.getConfig();
    const url = `${baseUrl}${path}`;

    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        const accessToken = await this.getAccessToken();

        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
            ...extraHeaders,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        // PATCH/algumas respostas do PayPal voltam 204 sem corpo.
        const responseBody = response.status === 204 ? undefined : await response.json().catch(() => undefined);

        if (response.ok) {
          return responseBody as T;
        }

        const classification = classifyPaypalStatus(response.status);
        if (classification === 'permanent') {
          throw new PaypalPermanentError(response.status, responseBody);
        }
        throw new PaypalTransientError(response.status, responseBody);
      } catch (error) {
        lastError = error;

        const isPermanent = error instanceof PaypalPermanentError;
        if (isPermanent || attempt === RETRY_DELAYS_MS.length) {
          throw error;
        }

        await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }

    throw lastError;
  }
}
