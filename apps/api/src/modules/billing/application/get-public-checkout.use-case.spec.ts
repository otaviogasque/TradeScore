import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { GetPublicCheckoutUseCase } from './get-public-checkout.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

describe('GetPublicCheckoutUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let useCase: GetPublicCheckoutUseCase;

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET_SANDBOX = 'a'.repeat(64);
    chargesRepository = { findByIdWithCustomer: jest.fn() };
    useCase = new GetPublicCheckoutUseCase(chargesRepository as ChargesRepository);
  });

  it('rejeita quando o token é inválido', async () => {
    await expect(useCase.execute('charge-1', 'token-invalido')).rejects.toThrow(UnauthorizedException);
    expect(chargesRepository.findByIdWithCustomer).not.toHaveBeenCalled();
  });

  it('rejeita quando não há token', async () => {
    await expect(useCase.execute('charge-1', undefined)).rejects.toThrow(UnauthorizedException);
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1', token)).rejects.toThrow(NotFoundException);
  });

  it('retorna um resumo seguro da cobrança específica, sem PII nem campos internos', async () => {
    const { token } = generateCheckoutLinkToken('charge-1');
    (chargesRepository.findByIdWithCustomer as jest.Mock).mockResolvedValue({
      id: 'charge-1',
      method: 'PIX',
      gateway: 'ASAAS',
      status: 'PENDING',
      amount: 500,
      dueDate: new Date('2026-08-01'),
      pixCopyPaste: 'copia-e-cola',
      pixQrCode: 'base64-qrcode',
      boletoUrl: null,
      checkoutUrl: null,
      externalChargeId: 'ext-123',
      idempotencyKey: 'abc',
      metadata: { description: 'interno' },
      payment: {
        customer: { id: 'customer-1', name: 'Maria Souza', cpfCnpj: '123.456.789-00', email: 'maria@example.com' },
      },
    });

    const result = await useCase.execute('charge-1', token);

    expect(result).toEqual({
      customerName: 'Maria Souza',
      charge: {
        id: 'charge-1',
        method: 'PIX',
        gateway: 'ASAAS',
        status: 'PENDING',
        amount: 500,
        dueDate: new Date('2026-08-01'),
        pixCopyPaste: 'copia-e-cola',
        pixQrCode: 'base64-qrcode',
        boletoUrl: null,
        checkoutUrl: null,
        installments: 1,
      },
    });
    expect(result).not.toHaveProperty('customerCpfCnpj');
    expect((result.charge as any).externalChargeId).toBeUndefined();
    expect((result.charge as any).metadata).toBeUndefined();
  });
});
