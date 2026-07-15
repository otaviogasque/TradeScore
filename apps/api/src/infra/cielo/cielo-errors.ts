import {
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';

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
    return new ServiceUnavailableException(
      'Gateway de pagamentos (Cielo) indisponível no momento — tente novamente.',
    );
  }
  if (error instanceof CieloPermanentError) {
    return new UnprocessableEntityException(
      'Gateway de pagamentos (Cielo) rejeitou a solicitação.',
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}
