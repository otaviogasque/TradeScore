import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { CreatePublicCieloCardChargeUseCase } from './create-public-cielo-card-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { CreateCieloCardChargeUseCase } from './create-cielo-card-charge.use-case';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

describe('CreatePublicCieloCardChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let createCieloCardChargeUseCase: Partial<CreateCieloCardChargeUseCase>;
  let useCase: CreatePublicCieloCardChargeUseCase;

  const card = {
    number: '4551870000000183',
    holder: 'FULANO',
    expirationDate: '12/2030',
    securityCode: '123',
    brand: 'Visa' as const,
  };

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET = 'a'.repeat(64);
    negotiationsRepository = { findById: jest.fn() };
    createCieloCardChargeUseCase = {
      execute: jest.fn().mockResolvedValue({
        id: 'charge-1',
        method: 'CREDIT_CARD',
        status: 'CONFIRMED',
        amount: 500,
        externalChargeId: 'pay_cielo_1',
        metadata: null,
      }),
    };
    useCase = new CreatePublicCieloCardChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      createCieloCardChargeUseCase as CreateCieloCardChargeUseCase,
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

  it('usa o valor da negociação (nunca um valor enviado pelo cliente) e força 1 parcela', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'negotiation-1',
      proposedAmount: 500,
    });

    await useCase.execute('negotiation-1', token, card);

    expect(createCieloCardChargeUseCase.execute).toHaveBeenCalledWith({
      negotiationId: 'negotiation-1',
      amount: 500,
      installments: 1,
      card,
    });
  });

  it('retorna só um resumo seguro, sem externalChargeId/metadata', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'negotiation-1',
      proposedAmount: 500,
    });

    const result = await useCase.execute('negotiation-1', token, card);

    expect(result).toEqual({ id: 'charge-1', method: 'CREDIT_CARD', status: 'CONFIRMED', amount: 500 });
  });
});
