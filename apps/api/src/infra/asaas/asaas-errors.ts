import {
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';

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

// Corpo de erro do Asaas: { errors: [{ code, description }] }.
function asaasErrorDescriptions(body: unknown): string {
  const errors = (body as { errors?: Array<{ description?: unknown }> } | undefined)?.errors;
  if (!Array.isArray(errors)) return '';
  return errors
    .map((e) => (typeof e?.description === 'string' ? e.description.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

export function mapAsaasErrorToHttpException(error: unknown): Error {
  if (error instanceof AsaasTransientError) {
    return new ServiceUnavailableException(
      'Gateway de pagamentos indisponível no momento — tente novamente.',
    );
  }
  if (error instanceof AsaasPermanentError) {
    // O motivo do Asaas (ex.: "O celular informado é inválido.") vai junto: sem
    // ele a Cobrança não sabia o que corrigir no cadastro do aluno.
    const motivos = asaasErrorDescriptions(error.body);
    return new UnprocessableEntityException(
      motivos
        ? `Gateway de pagamentos rejeitou a solicitação: ${motivos}`
        : 'Gateway de pagamentos rejeitou a solicitação.',
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}
