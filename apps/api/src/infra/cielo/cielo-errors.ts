import {
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { sanitizeForLog } from '../../shared/utils/sanitize-for-log';

const logger = new Logger('CieloAdapter');

export class CieloTransientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: unknown,
  ) {
    super(`Cielo retornou erro temporário (status ${statusCode})`);
  }
}

export class CieloPermanentError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: unknown,
  ) {
    super(`Cielo retornou erro definitivo (status ${statusCode})`);
  }
}

export function classifyCieloStatus(
  statusCode: number,
): 'transient' | 'permanent' {
  if (statusCode === 429 || statusCode >= 500) return 'transient';
  return 'permanent';
}

export function mapCieloErrorToHttpException(error: unknown): Error {
  if (error instanceof CieloTransientError) {
    // Nunca expor o body cru da Cielo ao cliente (pode conter dado sensível) — mas
    // logar server-side é essencial pra diagnosticar por que a transação foi recusada
    // (a mensagem HTTP devolvida é sempre genérica de propósito).
    logger.warn(`Cielo retornou erro temporário (status ${error.statusCode}): ${JSON.stringify(sanitizeForLog(error.body))}`);
    return new ServiceUnavailableException(
      'Gateway de pagamentos (Cielo) indisponível no momento — tente novamente.',
    );
  }
  if (error instanceof CieloPermanentError) {
    logger.warn(`Cielo rejeitou a transação (status ${error.statusCode}): ${JSON.stringify(sanitizeForLog(error.body))}`);
    return new UnprocessableEntityException(
      'Gateway de pagamentos (Cielo) rejeitou a solicitação.',
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}
