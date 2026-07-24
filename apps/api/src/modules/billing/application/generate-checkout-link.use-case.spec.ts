import { ConflictException, NotFoundException } from '@nestjs/common';
import { GenerateCheckoutLinkUseCase } from './generate-checkout-link.use-case';
import { ChargesRepository } from '../infra/charges.repository';

describe('GenerateCheckoutLinkUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: GenerateCheckoutLinkUseCase;

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    process.env.CHECKOUT_PUBLIC_URL_SANDBOX = 'https://payment.tradestars.com.br';
    chargesRepository = { findById: jest.fn() };
    useCase = new GenerateCheckoutLinkUseCase(chargesRepository as ChargesRepository);
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
  });

  it('gera uma URL de checkout apontando para a cobrança específica, com token e validade', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ id: 'charge-1' });

    const result = await useCase.execute('charge-1');

    expect(result.url).toMatch(
      /^https:\/\/payment\.tradestars\.com\.br\/charge\/charge-1\?token=.+$/,
    );
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('lança ConflictException para cobrança Cielo recorrente MANUAL (nunca tem link público)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      gateway: 'CIELO',
      metadata: { cycleIndex: 1, totalCycles: 3, manual: true },
    });

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
  });
});
