import { NotFoundException } from '@nestjs/common';
import { CreateCieloRecurringChargeUseCase } from './create-cielo-recurring-charge.use-case';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { ChargesRepository } from '../infra/charges.repository';

describe('CreateCieloRecurringChargeUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let paymentsRepository: Partial<PaymentsRepository>;
  let chargesRepository: Partial<ChargesRepository>;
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
    // Por padrão finge que não existe lote anterior — o teste de idempotência
    // sobrescreve para simular um lote já criado.
    chargesRepository = { findAllActiveByBatchKey: jest.fn().mockResolvedValue([]) };
    useCase = new CreateCieloRecurringChargeUseCase(
      negotiationsRepository as NegotiationsRepository,
      paymentsRepository as PaymentsRepository,
      chargesRepository as ChargesRepository,
    );
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute(input)).rejects.toThrow(NotFoundException);
  });

  // Cada rota de gateway é chamável direto, sem passar pelo CreateChargeUseCase —
  // as duas travas precisam existir em todas, senão a API contorna o que a tela
  // respeita.
  it('recusa emitir cobrança para cliente na blacklist, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      customer: { ...(negotiation as any).customer, name: 'Fulano', blacklistedAt: new Date('2026-08-01'), blacklistReason: 'falecimento' },
    });

    await expect(useCase.execute(input as any)).rejects.toThrow(/blacklist/);
    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
  });

  it('recusa emitir cobrança com desconto pendente de aprovação, sem persistir nada', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({
      ...negotiation,
      discountApprovalStatus: 'PENDING',
    });

    await expect(useCase.execute(input as any)).rejects.toThrow(/aguardando aprovação/);
    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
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

  it('grava uma idempotencyKey ÚNICA por charge (mesmo prefixo de lote, sufixo por índice de ciclo)', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    const keys = call.charges.map((c: any) => c.idempotencyKey);
    // Únicas entre si — permite unique de verdade no banco (ver migração).
    expect(new Set(keys).size).toBe(keys.length);
    // Mesmo prefixo (batchKey) — é isso que agrupa o lote na busca por idempotência.
    const prefixes = new Set(keys.map((k: string) => k.split(':')[0]));
    expect(prefixes.size).toBe(1);
  });

  it('não cria um segundo lote (idempotência) quando já existem charges ativas com a mesma chave — evita cobrar o cliente duas vezes', async () => {
    (chargesRepository.findAllActiveByBatchKey as jest.Mock).mockResolvedValue(createdCharges);

    const result = await useCase.execute(input);

    expect(paymentsRepository.createWithCharges).not.toHaveBeenCalled();
    expect(result.charges).toEqual(createdCharges);
  });

  it('manual=true marca metadata.manual=true em cada charge, preservando gateway CIELO', async () => {
    await useCase.execute({ ...input, manual: true });

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    expect(call.gateway).toBe('CIELO');
    call.charges.forEach((c: any) => {
      expect(c.gateway).toBe('CIELO');
      expect((c.metadata as any).manual).toBe(true);
    });
    expect(call.charges[0].metadata).toEqual({ cycleIndex: 1, totalCycles: 3, manual: true });
  });

  it('manual ausente/false não inclui a chave manual na metadata', async () => {
    await useCase.execute(input);

    const call = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0];
    call.charges.forEach((c: any) => {
      expect((c.metadata as any).manual).toBeUndefined();
    });
  });

  it('manual=true usa um batchKey diferente do automático (não colide idempotência entre os dois modos)', async () => {
    await useCase.execute({ ...input, manual: true });
    const manualKeys = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0].charges.map(
      (c: any) => c.idempotencyKey,
    );

    (paymentsRepository.createWithCharges as jest.Mock).mockClear();
    await useCase.execute(input);
    const autoKeys = (paymentsRepository.createWithCharges as jest.Mock).mock.calls[0][0].charges.map(
      (c: any) => c.idempotencyKey,
    );

    expect(new Set([...manualKeys, ...autoKeys]).size).toBe(manualKeys.length + autoKeys.length);
  });
});
