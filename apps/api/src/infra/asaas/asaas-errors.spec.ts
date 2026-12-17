import { AsaasPermanentError, AsaasTransientError, mapAsaasErrorToHttpException } from './asaas-errors';

describe('mapAsaasErrorToHttpException', () => {
  it('inclui o motivo devolvido pelo Asaas no erro definitivo', () => {
    const erro = new AsaasPermanentError(400, {
      errors: [{ code: 'invalid_mobilePhone', description: 'O celular informado é inválido.' }],
    });
    expect(mapAsaasErrorToHttpException(erro).message).toBe(
      'Gateway de pagamentos rejeitou a solicitação: O celular informado é inválido.',
    );
  });

  it('junta vários motivos', () => {
    const erro = new AsaasPermanentError(400, {
      errors: [{ description: 'Motivo A.' }, { description: 'Motivo B.' }],
    });
    expect(mapAsaasErrorToHttpException(erro).message).toBe(
      'Gateway de pagamentos rejeitou a solicitação: Motivo A. Motivo B.',
    );
  });

  it('mantém a mensagem genérica quando o corpo não traz motivo', () => {
    for (const body of [undefined, {}, { errors: [] }, { errors: [{ code: 'x' }] }, 'texto']) {
      expect(mapAsaasErrorToHttpException(new AsaasPermanentError(400, body)).message).toBe(
        'Gateway de pagamentos rejeitou a solicitação.',
      );
    }
  });

  it('erro temporário continua com a mensagem de indisponibilidade', () => {
    expect(mapAsaasErrorToHttpException(new AsaasTransientError(503, undefined)).message).toBe(
      'Gateway de pagamentos indisponível no momento — tente novamente.',
    );
  });
});
