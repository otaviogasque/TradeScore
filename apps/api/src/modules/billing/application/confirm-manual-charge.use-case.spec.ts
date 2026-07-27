import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfirmManualChargeUseCase } from './confirm-manual-charge.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { ReceiptsRepository } from '../../receipts/infra/receipts.repository';

describe('ConfirmManualChargeUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let negotiationChargePlansRepository: Partial<NegotiationChargePlansRepository>;
  let receiptsRepository: Partial<ReceiptsRepository>;
  let useCase: ConfirmManualChargeUseCase;

  const pendingManualCharge = {
    id: 'charge-1',
    gateway: 'MANUAL',
    status: 'PENDING',
    negotiationChargePlanId: 'plan-1',
  };

  beforeEach(() => {
    chargesRepository = {
      findById: jest.fn().mockResolvedValue(pendingManualCharge),
      confirmManual: jest.fn().mockResolvedValue({ ...pendingManualCharge, status: 'CONFIRMED' }),
    };
    negotiationChargePlansRepository = {
      findById: jest.fn().mockResolvedValue({ id: 'plan-1', negotiationId: 'neg-1' }),
    };
    receiptsRepository = {
      findAll: jest.fn().mockResolvedValue({ data: [{ id: 'receipt-1', status: 'VALIDATED' }], total: 1 }),
    };

    useCase = new ConfirmManualChargeUseCase(
      chargesRepository as ChargesRepository,
      negotiationChargePlansRepository as NegotiationChargePlansRepository,
      receiptsRepository as ReceiptsRepository,
    );
  });

  it('lança NotFoundException quando a cobrança não existe', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('charge-1', 'user-1')).rejects.toThrow(NotFoundException);
  });

  it('lança ConflictException quando a cobrança não é gateway=MANUAL nem CIELO recorrente manual', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ ...pendingManualCharge, gateway: 'ASAAS' });

    await expect(useCase.execute('charge-1', 'user-1')).rejects.toThrow(ConflictException);
  });

  it('lança ConflictException quando é CIELO recorrente automático (sem metadata.manual)', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      ...pendingManualCharge,
      gateway: 'CIELO',
      metadata: { cycleIndex: 1, totalCycles: 3 },
    });

    await expect(useCase.execute('charge-1', 'user-1')).rejects.toThrow(ConflictException);
  });

  it('confirma uma cobrança CIELO recorrente MANUAL (metadata.manual=true) com comprovante validado', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({
      ...pendingManualCharge,
      gateway: 'CIELO',
      metadata: { cycleIndex: 1, totalCycles: 3, manual: true },
    });

    const result = await useCase.execute('charge-1', 'user-1');

    expect(chargesRepository.confirmManual).toHaveBeenCalledWith('charge-1', 'user-1');
    expect(result.status).toBe('CONFIRMED');
  });

  it('lança ConflictException quando a cobrança já não está mais PENDING', async () => {
    (chargesRepository.findById as jest.Mock).mockResolvedValue({ ...pendingManualCharge, status: 'CONFIRMED' });

    await expect(useCase.execute('charge-1', 'user-1')).rejects.toThrow(ConflictException);
  });

  it('lança ConflictException quando não há comprovante validado para a negociação', async () => {
    (receiptsRepository.findAll as jest.Mock).mockResolvedValue({ data: [], total: 0 });

    await expect(useCase.execute('charge-1', 'user-1')).rejects.toThrow(ConflictException);
    expect(chargesRepository.confirmManual).not.toHaveBeenCalled();
  });

  it('confirma a cobrança quando há comprovante validado', async () => {
    const result = await useCase.execute('charge-1', 'user-1');

    expect(negotiationChargePlansRepository.findById).toHaveBeenCalledWith('plan-1');
    expect(receiptsRepository.findAll).toHaveBeenCalledWith('neg-1', 'validado', 1, 1);
    expect(chargesRepository.confirmManual).toHaveBeenCalledWith('charge-1', 'user-1');
    expect(result.status).toBe('CONFIRMED');
  });
});
