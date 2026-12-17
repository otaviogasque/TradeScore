import {
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';

const logger = new Logger('PaypalAdapter');

export class PaypalTransientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: unknown,
  ) {
    super(`PayPal retornou erro temporário (status ${statusCode})`);
  }
}

export class PaypalPermanentError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: unknown,
  ) {
    super(`PayPal retornou erro definitivo (status ${statusCode})`);
  }
}

export function classifyPaypalStatus(
  statusCode: number,
): 'transient' | 'permanent' {
  if (statusCode === 429 || statusCode >= 500) return 'transient';
  return 'permanent';
}

export function mapPaypalErrorToHttpException(error: unknown): Error {
  if (error instanceof PaypalTransientError) {
    // Nunca expor o body cru do PayPal ao cliente (pode conter dado sensível) — mas
    // logar server-side é essencial pra diagnosticar por que a chamada falhou (a
    // mensagem HTTP devolvida é sempre genérica de propósito).
    logger.warn(`PayPal retornou erro temporário (status ${error.statusCode}): ${JSON.stringify(error.body)}`);
    return new ServiceUnavailableException(
      'Gateway de pagamentos (PayPal) indisponível no momento — tente novamente.',
    );
  }
  if (error instanceof PaypalPermanentError) {
    logger.warn(`PayPal rejeitou a solicitação (status ${error.statusCode}): ${JSON.stringify(error.body)}`);
    // Só o código do erro (ex.: ORDER_NOT_APPROVED) vai ao cliente, nunca o body.
    const issues = paypalIssues(error.body);
    const motivo = issues.map((i) => PAYPAL_ISSUE_PT[i] ?? i).join('; ');
    return new UnprocessableEntityException(
      motivo
        ? `Gateway de pagamentos (PayPal) rejeitou a solicitação: ${motivo}`
        : 'Gateway de pagamentos (PayPal) rejeitou a solicitação.',
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}

const PAYPAL_ISSUE_PT: Record<string, string> = {
  ORDER_NOT_APPROVED: 'o comprador ainda não aprovou o pagamento no PayPal',
};

// Códigos de erro do PayPal: { details: [{ issue }] } ou { name }. Só códigos em
// MAIÚSCULAS_COM_SUBLINHADO passam — texto livre pode trazer dado do pagador.
function paypalIssues(body: unknown): string[] {
  const b = body as { details?: Array<{ issue?: unknown }>; name?: unknown } | undefined;
  const codes = Array.isArray(b?.details) ? b!.details.map((d) => d?.issue) : [b?.name];
  return [...new Set(codes.filter((c): c is string => typeof c === 'string' && /^[A-Z0-9_]{3,64}$/.test(c)))];
}
