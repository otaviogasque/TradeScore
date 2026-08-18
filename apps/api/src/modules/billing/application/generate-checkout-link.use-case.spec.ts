import { ConflictException, NotFoundException } from '@nestjs/common';
import { GenerateCheckoutLinkUseCase } from './generate-checkout-link.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

describe('GenerateCheckoutLinkUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: GenerateCheckoutLinkUseCase;

  const charge = (overrides: any = {}) => ({
    id: 'charge-1',
    metadata: null,
    ...overrides,
    payment: {
      customer: { name: 'Cliente', blacklistedAt: null, blacklistReason: null },
      negotiation: { discountApprovalStatus: 'APPROVED' },
      ...(overrides.payment ?? {}),
    },
  });

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    process.env.CHECKOUT_PUBLIC_URL_SANDBOX = 'https://payment.tradestars.com.br';
    chargesRepository = { findByIdWithPaymentContext: jest.fn() };
    useCase = new GenerateCheckoutLinkUseCase(chargesRepository as ChargesRepository);
  });

  const mockCharge = (value: any) =>
    (chargesRepository.findByIdWithPaymentContext as jest.Mock).mockResolvedValue(value);

  it('lança NotFoundException quando a cobrança não existe', async () => {
    mockCharge(null);

    await expect(useCase.execute('charge-1')).rejects.toThrow(NotFoundException);
  });

  it('gera uma URL de checkout apontando para a cobrança específica, com token e validade', async () => {
    mockCharge(charge());

    const result = await useCase.execute('charge-1');

    expect(result.url).toMatch(
      /^https:\/\/payment\.tradestars\.com\.br\/charge\/charge-1\?token=.+$/,
    );
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('lança ConflictException para cobrança Cielo recorrente MANUAL (nunca tem link público)', async () => {
    mockCharge(
      charge({ gateway: 'CIELO', metadata: { cycleIndex: 1, totalCycles: 3, manual: true } }),
    );

    await expect(useCase.execute('charge-1')).rejects.toThrow(ConflictException);
  });

  // O link é público e sobrevive à sessão: a cobrança pode ter sido criada antes
  // de o cliente entrar na blacklist, e sem a guarda aqui o link ainda saía.
  it('recusa gerar link para cliente na blacklist', async () => {
    mockCharge(
      charge({
        payment: {
          customer: { name: 'Cliente', blacklistedAt: new Date(), blacklistReason: 'fraude' },
          negotiation: { discountApprovalStatus: 'APPROVED' },
        },
      }),
    );

    await expect(useCase.execute('charge-1')).rejects.toThrow(InvalidOperationException);
  });

  it('recusa gerar link enquanto o desconto está pendente de aprovação', async () => {
    mockCharge(
      charge({
        payment: {
          customer: { name: 'Cliente', blacklistedAt: null, blacklistReason: null },
          negotiation: { discountApprovalStatus: 'PENDING' },
        },
      }),
    );

    await expect(useCase.execute('charge-1')).rejects.toThrow(InvalidOperationException);
  });
});
