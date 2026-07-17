import { NotFoundException } from '@nestjs/common';
import { CreateCieloRecurringChargeUseCase } from './create-cielo-recurring-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';

describe('CreateCieloRecurringChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let useCase: CreateCieloRecurringChargeUseCase;

  const negotiation = { id: 'neg-1', customerId: 'cust-1' };
  const input = {
    negotiationId: 'neg-1',
    totalValue: 600,
    installments: 3,
    firstDueDate: '2026-08-01',
    negotiationChargePlanId: 'plan-1',
  };
  const createdCharges = [
    { id: 'charge-1', amount: 200, status: 'PENDING', gateway: 'CIELO' },
    { id: 'charge-2', amount: 200, status: 'PENDING', gateway: 'CIELO' },
    { id: 'charge-3', amount: 200, status: 'PENDING', gateway: 'CIELO' },
  ];

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn().mockResolvedValue(negotiation) };
    paymentsRepository = {
      createWithCharges: jest.fn().mockResolvedValue({ payment: { id: 'payment-1' }, charges: createdCharges }),
    };
    useCase = new CreateCieloRecurringChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      paymentsRepository as PaymentsRepository,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
  });

  it('cria uma Charge por ciclo, gateway CIELO, sem cardToken nem externalChargeId', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    expect(call.gateway).toBe('CIELO');
    expect(call.charges).toHaveLength(3);
    call.charges.forEach((c: any) => {
      expect(c.gateway).toBe('CIELO');
      expect(c.externalChargeId).toBeUndefined();
      expect((c.metadata as any).cardToken).toBeUndefined();
      expect(c.negotiationChargePlanId).toBe('plan-1');
    });
  });

  it('calcula vencimento mensal sequencial (UTC-safe) e valor por ciclo', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    expect(call.charges[0].amount).toBe(200);
    expect(call.charges[0].dueDate.toISOString().slice(0, 10)).toBe('2026-08-01');
    expect(call.charges[1].dueDate.toISOString().slice(0, 10)).toBe('2026-09-01');
    expect(call.charges[2].dueDate.toISOString().slice(0, 10)).toBe('2026-10-01');
  });

  it('marca cycleIndex/totalCycles na metadata de cada charge', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    expect(call.charges[0].metadata).toEqual({ cycleIndex: 1, totalCycles: 3 });
    expect(call.charges[1].metadata).toEqual({ cycleIndex: 2, totalCycles: 3 });
    expect(call.charges[2].metadata).toEqual({ cycleIndex: 3, totalCycles: 3 });
  });

  it('devolve as charges criadas', async () => {
    const result = await useCase.execute(input);
    expect(result.charges).toEqual(createdCharges);
  });
});
