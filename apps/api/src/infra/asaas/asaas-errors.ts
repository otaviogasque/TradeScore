import {
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';

const logger = new Logger('AsaasAdapter');

export class AsaasTransientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: unknown,
  ) {
    super(`Asaas retornou erro temporário (status ${statusCode})`);
  }
}

export class AsaasPermanentError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: unknown,
  ) {
    super(`Asaas retornou erro definitivo (status ${statusCode})`);
  }
}

export function classifyAsaasStatus(
  statusCode: number,
): 'transient' | 'permanent' {
  if (statusCode === 429 || statusCode >= 500) return 'transient';
  return 'permanent';
}

export function mapAsaasErrorToHttpException(error: unknown): Error {
  if (error instanceof AsaasTransientError) {
    // Nunca expor o body cru da Asaas ao cliente (pode conter dado sensível) — mas
    // logar server-side é essencial pra diagnosticar por que a chamada falhou (a
    // mensagem HTTP devolvida é sempre genérica de propósito). Mesmo padrão de
    // mapCieloErrorToHttpException/mapPaypalErrorToHttpException.
    logger.warn(`Asaas retornou erro temporário (status ${error.statusCode}): ${JSON.stringify(error.body)}`);
    return new ServiceUnavailableException(
      'Gateway de pagamentos indisponível no momento — tente novamente.',
    );
  }
  if (error instanceof AsaasPermanentError) {
    logger.warn(`Asaas rejeitou a solicitação (status ${error.statusCode}): ${JSON.stringify(error.body)}`);
    return new UnprocessableEntityException(
      'Gateway de pagamentos rejeitou a solicitação.',
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}
