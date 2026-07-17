import { Injectable } from '@nestjs/common';
import {
  CieloPermanentError,
  CieloTransientError,
  classifyCieloStatus,
} from './cielo-errors';

// Produto separado da API 3.0 direta (ver cielo-http.client.ts) — outra autenticação,
// outra base de URL, sem sandbox (a Cielo só oferece "Modo de Teste" numa conta de
// produção real; não há ambiente de homologação equivalente ao apisandbox.*).
interface CieloCheckoutConfig {
  merchantId: string;
  clientId: string;
  clientSecret: string;
  baseUrl: string;
}

function getConfig(): CieloCheckoutConfig {
  const merchantId = process.env.CIELO_CHECKOUT_MERCHANT_ID;
  const clientId = process.env.CIELO_CHECKOUT_CLIENT_ID;
  const clientSecret = process.env.CIELO_CHECKOUT_CLIENT_SECRET;
  const baseUrl = process.env.CIELO_CHECKOUT_BASE_URL;

  if (!merchantId || !clientId || !clientSecret || !baseUrl) {
    throw new Error(
      'Cielo Checkout não configurada — defina CIELO_CHECKOUT_MERCHANT_ID, CIELO_CHECKOUT_CLIENT_ID, CIELO_CHECKOUT_CLIENT_SECRET e CIELO_CHECKOUT_BASE_URL.',
    );
  }

  return { merchantId, clientId, clientSecret, baseUrl };
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

@Injectable()
export class CieloCheckoutHttpClient {
  private cachedToken: CachedToken | null = null;

  // Cria o pedido/página de pagamento hospedada — só devolve a CheckoutUrl (a
  // criação da página NÃO cria uma transação; isso só acontece quando o cliente
  // final conclui o pagamento na página da Cielo).
  async createOrder(body: unknown): Promise<{ checkoutUrl: string }> {
    const { merchantId, baseUrl } = getConfig();

    const response = await fetch(`${baseUrl}/api/public/v1/orders/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', MerchantId: merchantId },
      body: JSON.stringify(body),
    });
    const responseBody = await response.json().catch(() => undefined);

    if (!response.ok) {
      throw classifyCieloStatus(response.status) === 'permanent'
        ? new CieloPermanentError(response.status, responseBody)
        : new CieloTransientError(response.status, responseBody);
    }

    const checkoutUrl = responseBody?.Settings?.CheckoutUrl;
    if (!checkoutUrl) throw new CieloPermanentError(response.status, responseBody);

    return { checkoutUrl };
  }

  // access_token expira em 1200s (20min) — renova com 60s de folga. Cache só em
  // memória do processo (mesma limitação de qualquer cache local: não persiste
  // entre reinicializações nem é compartilhado entre instâncias).
  private async getAccessToken(): Promise<string> {
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt) {
      return this.cachedToken.value;
    }

    const { clientId, clientSecret, baseUrl } = getConfig();
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await fetch(`${baseUrl}/api/public/v2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    const body = await response.json().catch(() => undefined);

    if (!response.ok || !body?.access_token) {
      throw classifyCieloStatus(response.status) === 'permanent'
        ? new CieloPermanentError(response.status, body)
        : new CieloTransientError(response.status, body);
    }

    const expiresInMs = (Number(body.expires_in) || 1200) * 1000;
    this.cachedToken = { value: body.access_token, expiresAt: Date.now() + expiresInMs - 60_000 };
    return this.cachedToken.value;
  }

  // Aceita tanto um checkout_cielo_order_number (monta a URL de consulta padrão)
  // quanto a Url completa que a notificação em formato JSON já entrega pronta —
  // ver HandleCieloCheckoutNotificationUseCase, que nunca confia no status que vem
  // no corpo da notificação (a Cielo não assina/autentica esse POST) e sempre
  // busca aqui o status real antes de aplicar qualquer mudança.
  async getOrderStatus(orderNumberOrUrl: string): Promise<unknown> {
    const { baseUrl } = getConfig();
    const token = await this.getAccessToken();
    const url = orderNumberOrUrl.startsWith('http')
      ? orderNumberOrUrl
      : `${baseUrl}/api/public/v2/orders/${orderNumberOrUrl}`;

    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json().catch(() => undefined);

    if (!response.ok) {
      throw classifyCieloStatus(response.status) === 'permanent'
        ? new CieloPermanentError(response.status, body)
        : new CieloTransientError(response.status, body);
    }

    return body;
  }
}
