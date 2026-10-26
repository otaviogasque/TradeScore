import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PaypalHttpClient } from '../../../infra/paypal/paypal-http.client';
import { PaypalPermanentError } from '../../../infra/paypal/paypal-errors';
import { gatewayEnv, gatewayEnvName } from '../../../shared/utils/gateway-env';

// Verifica que um webhook realmente veio do PayPal (não de um atacante forjando o
// payload) — via chamada à própria API do PayPal, sem precisar validar certificado
// localmente. Necessário porque, diferente das outras rotas /api/public/*, este
// endpoint precisa aceitar POSTs de fora sem token assinado nosso — a autenticidade
// vem inteiramente dessa verificação.
export interface PaypalWebhookHeaders {
  transmissionId: string;
  transmissionTime: string;
  certUrl: string;
  authAlgo: string;
  transmissionSig: string;
}

const MOTIVO_INDISPONIVEL = 'Não foi possível verificar o webhook agora. Tente novamente.';

/**
 * Os cinco headers existem e o certificado é do PayPal?
 *
 * Checado ANTES de chamar o PayPal (VULN-004, 28/09/2026). Sem isto, um POST sem
 * os headers ia para a API de verificação com campos `undefined`, o PayPal
 * respondia 400, a exceção subia e a rota devolvia 500. Pior que o 500: toda
 * requisição anônima custava duas chamadas nossas ao PayPal (token + verificação)
 * — dava para gastar a nossa cota na API deles mandando POST em massa aqui.
 *
 * O domínio do `cert_url` é a checagem que a própria documentação do PayPal
 * recomenda: o certificado que valida a assinatura tem de ser servido por eles.
 */
export function hasPlausiblePaypalHeaders(headers: Partial<PaypalWebhookHeaders>): boolean {
  const obrigatorios = [
    headers.transmissionId,
    headers.transmissionTime,
    headers.certUrl,
    headers.authAlgo,
    headers.transmissionSig,
  ];
  if (obrigatorios.some((v) => typeof v !== 'string' || v.trim() === '')) return false;

  let cert: URL;
  try {
    cert = new URL(headers.certUrl as string);
  } catch {
    return false;
  }
  const host = cert.hostname.toLowerCase();
  return cert.protocol === 'https:' && (host === 'paypal.com' || host.endsWith('.paypal.com'));
}

@Injectable()
export class PaypalWebhooksAdapter {
  private readonly logger = new Logger(PaypalWebhooksAdapter.name);

  constructor(private readonly http: PaypalHttpClient) {}

  /**
   * true = o PayPal confirmou; false = não é do PayPal (vira 401).
   *
   * Não conseguir verificar é outra coisa: config ausente ou PayPal fora do ar
   * vira 503, com o detalhe só no log. Não pode virar 401 nem 200 — o PayPal
   * reenvia o webhook a qualquer resposta que não seja 2xx, e é essa retentativa
   * que salva o evento de um pagamento real enquanto o problema dura.
   */
  async verifySignature(headers: Partial<PaypalWebhookHeaders>, event: unknown): Promise<boolean> {
    if (!hasPlausiblePaypalHeaders(headers)) return false;

    const webhookId = gatewayEnv('paypal', 'PAYPAL_WEBHOOK_ID');
    if (!webhookId) {
      this.logger.error(`PayPal não configurado — defina ${gatewayEnvName('paypal', 'PAYPAL_WEBHOOK_ID')}. Webhook recusado com 503.`);
      throw new ServiceUnavailableException(MOTIVO_INDISPONIVEL);
    }

    try {
      const response = await this.http.request<{ verification_status: string }>(
        'POST',
        '/v1/notifications/verify-webhook-signature',
        {
          transmission_id: headers.transmissionId,
          transmission_time: headers.transmissionTime,
          cert_url: headers.certUrl,
          auth_algo: headers.authAlgo,
          transmission_sig: headers.transmissionSig,
          webhook_id: webhookId,
          webhook_event: event,
        },
      );
      return response?.verification_status === 'SUCCESS';
    } catch (error) {
      // 400/422 = o PayPal não reconhece o que mandaram: não é dele. 401/403
      // ficam de fora de propósito — são a NOSSA credencial recusada (token
      // OAuth), e tratá-los como assinatura inválida descartaria em silêncio todo
      // pagamento real enquanto a credencial estivesse quebrada.
      if (error instanceof PaypalPermanentError && (error.statusCode === 400 || error.statusCode === 422)) {
        this.logger.warn(`PayPal recusou verificar o webhook (status ${error.statusCode}) — tratado como assinatura inválida.`);
        return false;
      }
      this.logger.error(`Falha ao verificar webhook no PayPal: ${error instanceof Error ? error.message : String(error)}`);
      throw new ServiceUnavailableException(MOTIVO_INDISPONIVEL);
    }
  }
}
