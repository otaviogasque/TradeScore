import { ProcessCieloRecurringChargesUseCase } from './process-cielo-recurring-charges.use-case';
import { ChargesRepository } from '../infra/charges.repository';
import { CieloAdapter } from '../infra/cielo.adapter';

describe('ProcessCieloRecurringChargesUseCase', () => {
  let chargesRepository: Partial<ChargesRepository>;
  let cielo: Partial<CieloAdapter>;
  let useCase: ProcessCieloRecurringChargesUseCase;

  const dueCharge = (id: string, cardToken = 'token-abc') => ({
    id,
    amount: 200,
    metadata: { totalCycles: 3, cardToken },
    payment: { customer: { name: 'Fulano', email: 'a@b.com' } },
  });

  beforeEach(() => {
    chargesRepository = {
      findDueCieloRecurringCharges: jest.fn().mockResolvedValue([]),
      resolveWithGatewayResult: jest.fn().mockResolvedValue(undefined),
      applyStatusFromGateway: jest.fn().mockResolvedValue(undefined),
    };
    cielo = {
      createTokenizedCardCharge: jest.fn().mockResolvedValue({
        externalChargeId: 'pay_cycle_2',
        status: 'CONFIRMED',
        raw: {},
      }),
    };
    useCase = new ProcessCieloRecurringChargesUseCase(
      chargesRepository as ChargesRepository,
      cielo as CieloAdapter,
    );
  });

  it('não faz nada quando não há ciclos vencidos', async () => {
    const result = await useCase.execute(new Date('2026-08-01'));

    expect(cielo.createTokenizedCardCharge).not.toHaveBeenCalled();
    expect(result).toEqual({ processed: 0, succeeded: 0, skipped: 0, failed: 0 });
  });

  it('cobra cada ciclo vencido usando o cardToken guardado na metadata', async () => {
    (chargesRepository.findDueCieloRecurringCharges as jest.Mock).mockResolvedValue([dueCharge('charge-2')]);

    await useCase.execute(new Date('2026-09-01'));

    expect(cielo.createTokenizedCardCharge).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 200, cardToken: 'token-abc', customer: { name: 'Fulano', email: 'a@b.com' } }),
    );
    expect(chargesRepository.resolveWithGatewayResult).toHaveBeenCalledWith('charge-2', {
      externalChargeId: 'pay_cycle_2',
      status: 'CONFIRMED',
      raw: {},
    });
  });

  it('conta sucesso/falha corretamente e processa todos os ciclos vencidos, mesmo com IDs diferentes', async () => {
    (chargesRepository.findDueCieloRecurringCharges as jest.Mock).mockResolvedValue([
      dueCharge('charge-2'),
      dueCharge('charge-3'),
    ]);
    (cielo.createTokenizedCardCharge as jest.Mock)
      .mockResolvedValueOnce({ externalChargeId: 'pay_2', status: 'CONFIRMED', raw: {} })
      .mockResolvedValueOnce({ externalChargeId: 'pay_3', status: 'FAILED', raw: {} });

    const result = await useCase.execute(new Date('2026-09-01'));

    expect(result).toEqual({ processed: 2, succeeded: 1, skipped: 0, failed: 1 });
  });

  // O caso que mais justifica a blacklist existir: alguém entra nela no meio de uma
  // recorrência (falecimento, ação judicial) e o agendador continuaria passando o
  // cartão todo mês, sem ninguém clicar em nada.
  it('suspende o ciclo de cliente na blacklist sem tocar no cartão', async () => {
    const bloqueado = dueCharge('charge-9');
    (bloqueado.payment.customer as any).blacklistedAt = new Date('2026-08-15');
    (chargesRepository.findDueCieloRecurringCharges as jest.Mock).mockResolvedValue([bloqueado]);

    const result = await useCase.execute(new Date('2026-09-01'));

    expect(cielo.createTokenizedCardCharge).not.toHaveBeenCalled();
    expect(result).toEqual({ processed: 1, succeeded: 0, skipped: 1, failed: 0 });
  });

  it('deixa o ciclo suspenso como PENDING, não como FAILED — blacklist suspende, não cancela', async () => {
    const bloqueado = dueCharge('charge-9');
    (bloqueado.payment.customer as any).blacklistedAt = new Date('2026-08-15');
    (chargesRepository.findDueCieloRecurringCharges as jest.Mock).mockResolvedValue([bloqueado]);

    await useCase.execute(new Date('2026-09-01'));

    expect(chargesRepository.applyStatusFromGateway).not.toHaveBeenCalled();
    expect(chargesRepository.resolveWithGatewayResult).not.toHaveBeenCalled();
  });

  it('suspende só o ciclo bloqueado e segue cobrando os demais do lote', async () => {
    const bloqueado = dueCharge('charge-9');
    (bloqueado.payment.customer as any).blacklistedAt = new Date('2026-08-15');
    (chargesRepository.findDueCieloRecurringCharges as jest.Mock).mockResolvedValue([
      bloqueado,
      dueCharge('charge-3'),
    ]);

    const result = await useCase.execute(new Date('2026-09-01'));

    expect(chargesRepository.resolveWithGatewayResult).toHaveBeenCalledWith('charge-3', expect.anything());
    expect(result).toEqual({ processed: 2, succeeded: 1, skipped: 1, failed: 0 });
  });

  it('marca a charge como FAILED e continua o lote quando a Cielo lança um erro', async () => {
    (chargesRepository.findDueCieloRecurringCharges as jest.Mock).mockResolvedValue([
      dueCharge('charge-2'),
      dueCharge('charge-3'),
    ]);
    (cielo.createTokenizedCardCharge as jest.Mock)
      .mockRejectedValueOnce(new Error('cartão expirado'))
      .mockResolvedValueOnce({ externalChargeId: 'pay_3', status: 'CONFIRMED', raw: {} });

    const result = await useCase.execute(new Date('2026-09-01'));

    expect(chargesRepository.applyStatusFromGateway).toHaveBeenCalledWith(
      'charge-2',
      'FAILED',
      expect.objectContaining({ error: expect.stringContaining('cartão expirado') }),
    );
    expect(chargesRepository.resolveWithGatewayResult).toHaveBeenCalledWith('charge-3', expect.anything());
    expect(result).toEqual({ processed: 2, succeeded: 1, skipped: 0, failed: 1 });
  });
});
