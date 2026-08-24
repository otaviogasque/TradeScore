import { NotFoundException } from '@nestjs/common';
import { CreateCieloCardChargeUseCase } from './create-cielo-card-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { CieloAdapter } from '../infra/cielo.adapter';

describe('CreateCieloCardChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let cielo: Partial<CieloAdapter>;
  let useCase: CreateCieloCardChargeUseCase;

  const negotiation = {
    id: 'neg-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Fulano', email: 'a@b.com' },
  };
  const dto = {
    negotiationId: 'neg-1',
    amount: 100,
    card: {
      number: '4551870000000183',
      holder: 'FULANO',
      expirationDate: '12/2030',
      securityCode: '123',
      brand: 'Visa' as const,
    },
  };

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    chargesRepository = {
      findActiveByIdempotencyKey: jest.fn().mockResolvedValue(null),
      applyStatusFromGateway: jest.fn().mockResolvedValue({ id: 'charge-1', status: 'CONFIRMED' }),
    };
    paymentsRepository = {
      createWithCharge: jest.fn().mockResolvedValue({
        payment: { id: 'payment-1' },
        charge: { id: 'charge-1', status: 'PENDING' },
      }),
    };
    cielo = {
      createCardCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_cielo_1',
        status: 'CONFIRMED',
        raw: { payment: { paymentId: 'pay_cielo_1', status: 2 } },
      }),
    };
    useCase = new CreateCieloCardChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
      cielo as CieloAdapter,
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

  it('retorna a cobrança ativa existente sem chamar a Cielo', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({ id: 'charge-existing' });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing' });
    expect(cielo.createCardCharge).not.toHaveBeenCalled();
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('cria a cobrança na Cielo, persiste com gateway CIELO e aplica o status já resolvido', async () => {
    const result = await useCase.execute(dto);

    expect(cielo.createCardCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: { name: 'Fulano', email: 'a@b.com' },
        amount: 100,
        card: dto.card,
      }),
    );
    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        gateway: 'CIELO',
        charge: expect.objectContaining({
          method: 'CREDIT_CARD',
          gateway: 'CIELO',
          externalChargeId: 'pay_cielo_1',
        }),
      }),
    );
    // Reaproveita applyStatusFromGateway em vez de confiar no status default do create —
    // é o que garante que Payment/PaymentEvent fiquem corretos mesmo com a Cielo
    // resolvendo tudo já na criação, sem depender de refresh/webhook.
    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith(
      'charge-1',
      'CONFIRMED',
      { payment: { paymentId: 'pay_cielo_1', status: 2 } },
    );
    expect(result).toEqual({ id: 'charge-1', status: 'CONFIRMED' });
  });

  it('repassa installments e description quando informados', async () => {
    await useCase.execute({ ...dto, installments: 3, description: 'Restante' });

    expect(cielo.createCardCharge).toHaveBeenCalledWith(
      expect.objectContaining({ installments: 3, description: 'Restante' }),
    );
  });
});
