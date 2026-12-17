import { PaypalPermanentError, PaypalTransientError, mapPaypalErrorToHttpException } from './paypal-errors';

describe('mapPaypalErrorToHttpException', () => {
  it('traduz ORDER_NOT_APPROVED', () => {
    const erro = new PaypalPermanentError(422, {
      name: 'UNPROCESSABLE_ENTITY',
      details: [{ issue: 'ORDER_NOT_APPROVED', description: 'Payer has not yet approved the Order.' }],
    });
    expect(mapPaypalErrorToHttpException(erro).message).toBe(
      'Gateway de pagamentos (PayPal) rejeitou a solicitação: o comprador ainda não aprovou o pagamento no PayPal',
    );
  });

  it('mostra o código de erro não traduzido, nunca a descrição livre', () => {
    const erro = new PaypalPermanentError(422, {
      details: [{ issue: 'INSTRUMENT_DECLINED', description: 'texto com dado do pagador', value: '4111…' }],
    });
    const msg = mapPaypalErrorToHttpException(erro).message;
    expect(msg).toBe('Gateway de pagamentos (PayPal) rejeitou a solicitação: INSTRUMENT_DECLINED');
    expect(msg).not.toContain('pagador');
  });

  it('usa o name quando não há details', () => {
    expect(mapPaypalErrorToHttpException(new PaypalPermanentError(400, { name: 'INVALID_REQUEST' })).message).toBe(
      'Gateway de pagamentos (PayPal) rejeitou a solicitação: INVALID_REQUEST',
    );
  });

  it('mantém a mensagem genérica sem código válido', () => {
    for (const body of [undefined, {}, { details: [{ issue: 'texto livre' }] }, 'x']) {
      expect(mapPaypalErrorToHttpException(new PaypalPermanentError(400, body)).message).toBe(
        'Gateway de pagamentos (PayPal) rejeitou a solicitação.',
      );
    }
  });

  it('erro temporário continua com a mensagem de indisponibilidade', () => {
    expect(mapPaypalErrorToHttpException(new PaypalTransientError(503, {})).message).toBe(
      'Gateway de pagamentos (PayPal) indisponível no momento — tente novamente.',
    );
  });
});
