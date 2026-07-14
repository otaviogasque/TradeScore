import { NotFoundException } from '@nestjs/common';
import { GenerateCheckoutLinkUseCase } from './generate-checkout-link.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';

describe('GenerateCheckoutLinkUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let useCase: GenerateCheckoutLinkUseCase;

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET = 'a'.repeat(64);
    process.env.CHECKOUT_PUBLIC_URL = 'https://payment.tradestars.com.br';
    negotiationsRepository = { findById: jest.fn() };
    useCase = new GenerateCheckoutLinkUseCase(negotiationsRepository as NegotiationsRepository);
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('negotiation-1')).rejects.toThrow(NotFoundException);
  });

  it('gera uma URL de checkout apontando para a negociação, com token e validade', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'negotiation-1' });

    const result = await useCase.execute('negotiation-1');

    expect(result.url).toMatch(
      /^https:\/\/payment\.tradestars\.com\.br\/sale\/negotiation-1\?token=.+$/,
    );
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
});
