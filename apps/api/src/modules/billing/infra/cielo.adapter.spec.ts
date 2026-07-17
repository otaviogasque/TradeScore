import { CieloAdapter, CieloCardChargeInput } from './cielo.adapter';
import { CieloHttpClient } from '../../../infra/cielo/cielo-http.client';

describe('CieloAdapter', () => {
  let http: { request: jest.Mock };
  let adapter: CieloAdapter;

  const baseInput: CieloCardChargeInput = {
    customer: { name: 'Fulano', email: 'a@b.com' },
    amount: 199.9,
    externalReference: 'key-1',
    description: 'Cobrança teste',
    card: {
      number: '4551870000000183',
      holder: 'FULANO DA SILVA',
      expirationDate: '12/2030',
      securityCode: '123',
      brand: 'Visa',
    },
  };

  beforeEach(() => {
    http = { request: jest.fn() };
    adapter = new CieloAdapter(http as unknown as CieloHttpClient);
  });

  describe('createCardCharge', () => {
    it('envia o valor em centavos e os dados do cartão para a Cielo', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_1', status: 2 } });

      await adapter.createCardCharge(baseInput);

      expect(http.request).toHaveBeenCalledWith(
        'POST',
        '/1/sales/',
        expect.objectContaining({
          MerchantOrderId: 'key-1',
          Customer: { Name: 'Fulano', Email: 'a@b.com' },
          Payment: expect.objectContaining({
            Type: 'CreditCard',
            Amount: 19990,
            Installments: 1,
            Capture: true,
            CreditCard: expect.objectContaining({
              CardNumber: '4551870000000183',
              Brand: 'Visa',
            }),
          }),
        }),
      );
    });

    it('usa o número de parcelas informado', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_1', status: 2 } });

      await adapter.createCardCharge({ ...baseInput, installments: 3 });

      expect(http.request).toHaveBeenCalledWith(
        'POST',
        '/1/sales/',
        expect.objectContaining({ Payment: expect.objectContaining({ Installments: 3 }) }),
      );
    });

    it('mapeia o status confirmado da Cielo para CONFIRMED', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_1', status: 2 } });

      const result = await adapter.createCardCharge(baseInput);

      expect(result).toEqual({
        externalChargeId: 'pay_1',
        status: 'CONFIRMED',
        raw: { payment: { paymentId: 'pay_1', status: 2 } },
      });
    });

    it('mapeia cartão negado (status 3) para FAILED sem lançar erro', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_2', status: 3, returnMessage: 'Not Authorized' } });

      const result = await adapter.createCardCharge(baseInput);

      expect(result.status).toBe('FAILED');
      expect(result.externalChargeId).toBe('pay_2');
    });

    it('pede tokenização (SaveCard) quando saveCard=true e devolve o cardToken recebido', async () => {
      http.request.mockResolvedValue({
        payment: { paymentId: 'pay_1', status: 2, creditCard: { cardToken: 'token-abc' } },
      });

      const result = await adapter.createCardCharge({ ...baseInput, saveCard: true });

      expect(http.request).toHaveBeenCalledWith(
        'POST',
        '/1/sales/',
        expect.objectContaining({ Payment: expect.objectContaining({ CreditCard: expect.objectContaining({ SaveCard: true }) }) }),
      );
      expect(result.cardToken).toBe('token-abc');
    });

    it('não manda SaveCard quando não pedido', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_1', status: 2 } });

      await adapter.createCardCharge(baseInput);

      const [, , body] = http.request.mock.calls[0];
      expect((body as any).Payment.CreditCard.SaveCard).toBeUndefined();
    });
  });

  describe('createTokenizedCardCharge', () => {
    const tokenizedInput = {
      customer: { name: 'Fulano', email: 'a@b.com' },
      amount: 199.9,
      externalReference: 'key-cycle-2',
      cardToken: 'token-abc',
    };

    it('cobra usando o CardToken, sempre em 1x, sem dado de cartão', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_9', status: 2 } });

      const result = await adapter.createTokenizedCardCharge(tokenizedInput);

      expect(http.request).toHaveBeenCalledWith(
        'POST',
        '/1/sales/',
        expect.objectContaining({
          MerchantOrderId: 'key-cycle-2',
          Payment: expect.objectContaining({
            Amount: 19990,
            Installments: 1,
            CreditCard: { CardToken: 'token-abc' },
          }),
        }),
      );
      expect(result).toEqual({ externalChargeId: 'pay_9', status: 'CONFIRMED', raw: { payment: { paymentId: 'pay_9', status: 2 } } });
    });

    it('mapeia recusa (status 3) para FAILED sem lançar erro', async () => {
      http.request.mockResolvedValue({ payment: { paymentId: 'pay_9', status: 3 } });

      const result = await adapter.createTokenizedCardCharge(tokenizedInput);

      expect(result.status).toBe('FAILED');
    });
  });

  describe('cancelCharge', () => {
    it('chama o void da Cielo com o id da transação', async () => {
      http.request.mockResolvedValue(undefined);

      await adapter.cancelCharge('pay_1');

      expect(http.request).toHaveBeenCalledWith('PUT', '/1/sales/pay_1/void');
    });
  });
});
