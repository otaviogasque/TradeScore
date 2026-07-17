import { NotFoundException } from '@nestjs/common';
import { CreatePendingCieloCardChargeUseCase } from './create-pending-cielo-card-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CieloCheckoutAdapter } from '../infra/cielo-checkout.adapter';
import { CieloPermanentError } from '../../../infra/cielo/cielo-errors';

describe('CreatePendingCieloCardChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let cieloCheckout: Partial<CieloCheckoutAdapter>;
  let useCase: CreatePendingCieloCardChargeUseCase;

  const negotiation = { id: 'neg-1', customerId: 'cust-1', customer: { name: 'Fulano', email: 'fulano@example.com' } };
  const dto = { negotiationId: 'neg-1', amount: 500 };

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    chargesRepository = { findActiveByIdempotencyKey: jest.fn().mockResolvedValue(null) };
    paymentsRepository = {
      createWithCharge: jest.fn().mockResolvedValue({
        payment: { id: 'payment-1' },
        charge: { id: 'charge-1', status: 'PENDING', gateway: 'CIELO', method: 'CREDIT_CARD' },
      }),
    };
    cieloCheckout = {
      createOrder: jest.fn().mockResolvedValue({ checkoutUrl: 'https://cieloecommerce.cielo.com.br/x' }),
    };
    useCase = new CreatePendingCieloCardChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      cieloCheckout as CieloCheckoutAdapter,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute(dto)).rejects.toThrow(NotFoundException);
  });

  it('retorna a cobrança pendente já existente sem criar outra nem chamar a Cielo', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({ id: 'charge-existing' });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing' });
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
    expect(cieloCheckout.createOrder).not.toHaveBeenCalled();
  });

  it('cria o pedido no Checkout Cielo e persiste a checkoutUrl/externalChargeId na cobrança', async () => {
    const result = await useCase.execute(dto);

    expect(cieloCheckout.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 500,
        customer: { name: 'Fulano', email: 'fulano@example.com' },
      }),
    );
    const callArg = (paymentsRepository.createWithCharge as jest.Mock).mock.calls[0][0];
    expect(callArg.charge.checkoutUrl).toBe('https://cieloecommerce.cielo.com.br/x');
    expect(callArg.charge.externalChargeId).toBeDefined();
    expect(callArg.charge.externalChargeId.length).toBeLessThanOrEqual(20);
    expect(callArg.charge.metadata).toEqual({ installments: 1 });
    expect(result).toEqual({ id: 'charge-1', status: 'PENDING', gateway: 'CIELO', method: 'CREDIT_CARD' });
  });

  it('guarda o número de parcelas escolhido pelo operador em metadata, pra usar depois na Cielo', async () => {
    await useCase.execute({ ...dto, installments: 3 });

    const callArg = (paymentsRepository.createWithCharge as jest.Mock).mock.calls[0][0];
    expect(callArg.charge.metadata).toEqual({ installments: 3 });
  });

  it('propaga um erro tratado da Cielo quando a criação do pedido falha', async () => {
    (cieloCheckout.createOrder as jest.Mock).mockRejectedValue(new CieloPermanentError(400, { message: 'invalid' }));

    await expect(useCase.execute(dto)).rejects.toThrow();
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });
});
