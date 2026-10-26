import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import {
  CieloPermanentError,
  CieloTransientError,
  classifyCieloStatus,
} from './cielo-errors';
import { gatewayEnv, gatewayEnvName } from '../../shared/utils/gateway-env';

const RETRY_DELAYS_MS = [300, 900];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// A Cielo responde em PascalCase (MerchantOrderId, Payment.PaymentId, ...) — converte
// para camelCase para ficar consistente com o resto do domínio, sem depender de um
// pacote externo (o formato é simples o bastante para uma conversão local).
function toCamelCase(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toCamelCase);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => [
        key.charAt(0).toLowerCase() + key.slice(1),
        toCamelCase(val),
      ]),
    );
  }
  return value;
}

@Injectable()
export class CieloHttpClient {
  private getConfig(): { merchantId: string; merchantKey: string; baseUrl: string } {
    // Produção quando o grupo está completo; senão sandbox — ver gateway-env.ts.
    const merchantId = gatewayEnv('cielo', 'CIELO_MERCHANT_ID');
    const merchantKey = gatewayEnv('cielo', 'CIELO_MERCHANT_KEY');
    const baseUrl = gatewayEnv('cielo', 'CIELO_BASE_URL');

    if (!merchantId || !merchantKey || !baseUrl) {
      throw new Error(
        `Cielo não configurada — defina ${gatewayEnvName('cielo', 'CIELO_MERCHANT_ID')}, ${gatewayEnvName('cielo', 'CIELO_MERCHANT_KEY')} e ${gatewayEnvName('cielo', 'CIELO_BASE_URL')}.`,
      );
    }

    return { merchantId, merchantKey, baseUrl };
  }

  async request<T>(method: 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    const { merchantId, merchantKey, baseUrl } = this.getConfig();
    const url = `${baseUrl}${path}`;

    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            MerchantId: merchantId,
            MerchantKey: merchantKey,
            RequestId: randomUUID(),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        const responseBody = await response.json().catch(() => undefined);

        if (response.ok) {
          return toCamelCase(responseBody) as T;
        }

        const classification = classifyCieloStatus(response.status);
        if (classification === 'permanent') {
          throw new CieloPermanentError(response.status, responseBody);
        }
        throw new CieloTransientError(response.status, responseBody);
      } catch (error) {
        lastError = error;

        const isPermanent = error instanceof CieloPermanentError;
        if (isPermanent || attempt === RETRY_DELAYS_MS.length) {
          throw error;
        }

        await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }

    throw lastError;
  }
}
