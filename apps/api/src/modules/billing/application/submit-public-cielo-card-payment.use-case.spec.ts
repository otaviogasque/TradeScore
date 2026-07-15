import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { SubmitPublicCieloCardPaymentUseCase } from './submit-public-cielo-card-payment.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

describe('SubmitPublicCieloCardPaymentUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let cielo: Partial<CieloAdapter>;
  let useCase: SubmitPublicCieloCardPaymentUseCase;

  const card = {
    number: '4551870000000183',
    holder: 'FULANO',
    expirationDate: '12/2030',
    securityCode: '123',
    brand: 'Visa' as const,
  };

  const negotiation = {
    id: 'negotiation-1',
    customer: { name: 'Fulano', email: 'a@b.com' },
  };

  const pendingCieloCharge = {
    id: 'charge-1',
    method: 'CREDIT_CARD',
    gateway: 'CIELO',
    status: 'PENDING',
    amount: 500,
    idempotencyKey: 'key-abc',
  };

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET = 'a'.repeat(64);
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    paymentsRepository = {
      findManyWithChargesByNegotiationId: jest.fn().mockResolvedValue([
        { id: 'payment-1', charges: [pendingCieloCharge] },
      ]),
    };
    chargesRepository = {
      resolveWithGatewayResult: jest.fn().mockResolvedValue({
        id: 'charge-1',
        method: 'CREDIT_CARD',
        status: 'CONFIRMED',
        amount: 500,
      }),
    };
    cielo = {
      createCardCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_cielo_1',
        status: 'CONFIRMED',
        raw: { payment: { paymentId: 'pay_cielo_1', status: 2 } },
      }),
    };
    useCase = new SubmitPublicCieloCardPaymentUseCase(
      negotiationsRepository as NegotiationsRepository,
      paymentsRepository as PaymentsRepository,
      chargesRepository as ChargesRepository,
      cielo as CieloAdapter,
    );
  });

  it('rejeita quando o token é inválido', async () => {
    await expect(useCase.execute('negotiation-1', 'token-invalido', card)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(negotiationsRepository.findById).not.toHaveBeenCalled();
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('negotiation-1', token, card)).rejects.toThrow(NotFoundException);
  });

  it('lança ConflictException quando não há cobrança de cartão Cielo pendente', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (paymentsRepository.findManyWithChargesByNegotiationId as jest.Mock).mockResolvedValue([]);

    await expect(useCase.execute('negotiation-1', token, card)).rejects.toThrow(ConflictException);
    expect(cielo.createCardCharge).not.toHaveBeenCalled();
  });

  it('cobra o valor exato da cobrança pendente já configurada pelo operador (nunca um valor do cliente)', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');

    await useCase.execute('negotiation-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 500, card, customer: { name: 'Fulano', email: 'a@b.com' }, installments: 1 }),
    );
  });

  it('usa o número de parcelas que o operador definiu ao criar a cobrança (guardado em metadata)', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (paymentsRepository.findManyWithChargesByNegotiationId as jest.Mock).mockResolvedValue([
      { id: 'payment-1', charges: [{ ...pendingCieloCharge, metadata: { installments: 6 } }] },
    ]);

    await useCase.execute('negotiation-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(expect.objectContaining({ installments: 6 }));
  });

  it('resolve a MESMA cobrança (não cria uma nova) com o resultado da Cielo', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');

    await useCase.execute('negotiation-1', token, card);

    expect(chargesRepository.resolveWithGatewayResult).toHaveBeenCalledWith('charge-1', {
      externalChargeId: 'pay_cielo_1',
      status: 'CONFIRMED',
      raw: { payment: { paymentId: 'pay_cielo_1', status: 2 } },
    });
  });

  it('permite retry sobre uma cobrança que já falhou antes (status FAILED)', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (paymentsRepository.findManyWithChargesByNegotiationId as jest.Mock).mockResolvedValue([
      { id: 'payment-1', charges: [{ ...pendingCieloCharge, status: 'FAILED' }] },
    ]);

    await useCase.execute('negotiation-1', token, card);

    expect(cielo.createCardCharge).toHaveBeenCalled();
  });

  it('não permite reaproveitar uma cobrança já CONFIRMED', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (paymentsRepository.findManyWithChargesByNegotiationId as jest.Mock).mockResolvedValue([
      { id: 'payment-1', charges: [{ ...pendingCieloCharge, status: 'CONFIRMED' }] },
    ]);

    await expect(useCase.execute('negotiation-1', token, card)).rejects.toThrow(ConflictException);
  });

  it('retorna só um resumo seguro, sem externalChargeId/metadata', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');

    const result = await useCase.execute('negotiation-1', token, card);

    expect(result).toEqual({ id: 'charge-1', method: 'CREDIT_CARD', status: 'CONFIRMED', amount: 500 });
  });
});
