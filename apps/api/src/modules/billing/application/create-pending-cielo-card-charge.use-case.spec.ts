import { NotFoundException } from '@nestjs/common';
import { CreatePendingCieloCardChargeUseCase } from './create-pending-cielo-card-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { ChargesRepository } from '../infra/charges.repository';
import { PaymentsRepository } from '../infra/payments.repository';

describe('CreatePendingCieloCardChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let useCase: CreatePendingCieloCardChargeUseCase;

  const negotiation = { id: 'neg-1', customerId: 'cust-1' };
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
    useCase = new CreatePendingCieloCardChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      chargesRepository as ChargesRepository,
      paymentsRepository as PaymentsRepository,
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

  it('retorna a cobrança pendente já existente sem criar outra', async () => {
    (chargesRepository.findActiveByIdempotencyKey as jest.Mock).mockResolvedValue({ id: 'charge-existing' });

    const result = await useCase.execute(dto);

    expect(result).toEqual({ id: 'charge-existing' });
    expect(paymentsRepository.createWithCharge).not.toHaveBeenCalled();
  });

  it('cria a cobrança PENDING sem externalChargeId, sem chamar nenhum gateway', async () => {
    const result = await useCase.execute(dto);

    expect(paymentsRepository.createWithCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        gateway: 'CIELO',
        charge: expect.objectContaining({ method: 'CREDIT_CARD', gateway: 'CIELO', amount: 500 }),
      }),
    );
    const callArg = (paymentsRepository.createWithCharge as jest.Mock).mock.calls[0][0];
    expect(callArg.charge.externalChargeId).toBeUndefined();
    expect(callArg.charge.metadata).toEqual({ installments: 1 });
    expect(result).toEqual({ id: 'charge-1', status: 'PENDING', gateway: 'CIELO', method: 'CREDIT_CARD' });
  });

  it('guarda o número de parcelas escolhido pelo operador em metadata, pra usar depois na Cielo', async () => {
    await useCase.execute({ ...dto, installments: 3 });

    const callArg = (paymentsRepository.createWithCharge as jest.Mock).mock.calls[0][0];
    expect(callArg.charge.metadata).toEqual({ installments: 3 });
  });
});
