import { NotFoundException } from '@nestjs/common';
import { CreateCardChargeUseCase } from './create-card-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { PaymentGatewayAdapter } from '../domain/payment-gateway.adapter';

describe('CreateCardChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let gateway: Partial<PaymentGatewayAdapter>;
  let useCase: CreateCardChargeUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', cpfCnpj: '123', email: 'a@b.com', phone: '119' },
  };
  const dto = { negotiationId: 'neg-1', amount: 100, dueDate: '2026-08-01' };

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    chargesRepository = { findActiveByIdempotencyKey: jest.fn().mockResolvedValue(null) };
    paymentsRepository = {
      createWithCharge: jest.fn().mockResolvedValue({
        payment: { id: 'payment-1' },
        charge: { id: 'charge-1', status: 'PENDING' },
      }),
    };
    gateway = {
      createCardCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_3',
        status: 'PENDING',
        checkoutUrl: 'https://checkout',
        raw: {},
      }),
    };
    useCase = new CreateCardChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      gateway as PaymentGatewayAdapter,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute(dto)).rejects.toThrow(NotFoundException);
  });

  // Cada rota de gateway é chamável direto, sem passar pelo CreateChargeUseCase —
  // as duas travas precisam existir em todas, senão a API contorna o que a tela
  // respeita.
  it('recusa emitir cobrança para cliente na blacklist, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      customer: { ...(negotiation as any).customer, name: 'Fulano', blacklistedAt: new Date('2026-08-01'), blacklistReason: 'falecimento' },
    });

    await expect(useCase.execute(dto as any)).rejects.toThrow(/blacklist/);
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('recusa emitir cobrança com desconto pendente de aprovação, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      discountApprovalStatus: 'PENDING',
    });

    await expect(useCase.execute(dto as any)).rejects.toThrow(/aguardando aprovação/);
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('retorna a cobrança ativa existente sem chamar a Asaas', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({ id: 'charge-existing' });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing' });
    expect(gateway.createCardCharge).not.toHaveBeenCalled();
  });

  it('cria a cobrança na Asaas e persiste com checkoutUrl mapeado', async () => {
    const result = await useCase.execute(dto);

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        charge: expect.objectContaining({ method: 'CREDIT_CARD', checkoutUrl: 'https://checkout', metadata: undefined }),
        chargeEvents: ['CHARGE_CREATED'],
      }),
    );
    expect(result).toEqual({ id: 'charge-1', status: 'PENDING' });
  });

  it('persiste description no metadata quando informada', async () => {
    await useCase.execute({ ...dto, description: 'Restante da negociação' });

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        charge: expect.objectContaining({ metadata: { description: 'Restante da negociação' } }),
      }),
    );
  });
});
