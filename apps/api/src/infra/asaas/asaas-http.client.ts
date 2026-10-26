import { Injectable } from '@nestjs/common';
import {
  AsaasPermanentError,
  AsaasTransientError,
  classifyAsaasStatus,
} from './asaas-errors';
import { gatewayEnv, gatewayEnvName } from '../../shared/utils/gateway-env';

const RETRY_DELAYS_MS = [300, 900];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class AsaasHttpClient {
  private getConfig(): { apiKey: string; baseUrl: string } {
    // Produção quando o grupo está completo; senão sandbox — ver gateway-env.ts.
    const apiKey = gatewayEnv('asaas', 'ASAAS_API_KEY');
    const baseUrl = gatewayEnv('asaas', 'ASAAS_BASE_URL');

    if (!apiKey || !baseUrl) {
      throw new Error(
        `Asaas não configurado — defina ${gatewayEnvName('asaas', 'ASAAS_API_KEY')} e ${gatewayEnvName('asaas', 'ASAAS_BASE_URL')}.`,
      );
    }

    return { apiKey, baseUrl };
  }

  async request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const { apiKey, baseUrl } = this.getConfig();
    const url = `${baseUrl}${path}`;

    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            access_token: apiKey,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });

        if (response.ok) {
          return (await response.json()) as T;
        }

        const responseBody = await response.json().catch(() => undefined);
        const classification = classifyAsaasStatus(response.status);

        if (classification === 'permanent') {
          throw new AsaasPermanentError(response.status, responseBody);
        }
        throw new AsaasTransientError(response.status, responseBody);
      } catch (error) {
        lastError = error;

        const isPermanent = error instanceof AsaasPermanentError;
        if (isPermanent || attempt === RETRY_DELAYS_MS.length) {
          throw error;
        }

        await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }

    throw lastError;
  }
}
