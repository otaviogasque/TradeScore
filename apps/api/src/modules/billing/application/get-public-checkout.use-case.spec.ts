import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { GetPublicCheckoutUseCase } from './get-public-checkout.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { generateCheckoutLinkToken } from '../domain/checkout-link-token';

describe('GetPublicCheckoutUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let useCase: GetPublicCheckoutUseCase;

  beforeEach(() => {
    process.env.CHECKOUT_LINK_SECRET = 'a'.repeat(64);
    negotiationsRepository = { findById: jest.fn() };
    paymentsRepository = { findManyWithChargesByNegotiationId: jest.fn() };
    useCase = new GetPublicCheckoutUseCase(
      negotiationsRepository as NegotiationsRepository,
      paymentsRepository as PaymentsRepository,
    );
  });

  it('rejeita quando o token é inválido', async () => {
    await expect(useCase.execute('negotiation-1', 'token-invalido')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(negotiationsRepository.findById).not.toHaveBeenCalled();
  });

  it('rejeita quando não há token', async () => {
    await expect(useCase.execute('negotiation-1', undefined)).rejects.toThrow(UnauthorizedException);
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('negotiation-1', token)).rejects.toThrow(NotFoundException);
  });

  it('retorna um resumo seguro da negociação com os pagamentos e cobranças, sem PII nem campos internos', async () => {
    const { token } = generateCheckoutLinkToken('negotiation-1');
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      id: 'negotiation-1',
      status: 'IN_PROGRESS',
      proposedAmount: 500,
      customer: { id: 'customer-1', name: 'Maria Souza', cpfCnpj: '123.456.789-00', email: 'maria@example.com' },
    });
    (paymentsRepository.findManyWithChargesByNegotiationId as jest.Mock).mockResolvedValue([
      {
        id: 'payment-1',
        status: 'PENDING',
        totalAmount: 500,
        currency: 'BRL',
        charges: [
          {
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
          },
        ],
      },
    ]);

    const result = await useCase.execute('negotiation-1', token);

    expect(result).toEqual({
      negotiationId: 'negotiation-1',
      customerName: 'Maria Souza',
      status: 'IN_PROGRESS',
      totalAmount: 500,
      payments: [
        {
          id: 'payment-1',
          status: 'PENDING',
          totalAmount: 500,
          currency: 'BRL',
          charges: [
            {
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
          ],
        },
      ],
    });
    expect(result).not.toHaveProperty('customerCpfCnpj');
    expect((result.payments[0].charges[0] as any).externalChargeId).toBeUndefined();
    expect((result.payments[0].charges[0] as any).metadata).toBeUndefined();
  });
});
