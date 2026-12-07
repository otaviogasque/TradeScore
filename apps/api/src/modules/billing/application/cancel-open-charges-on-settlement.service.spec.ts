import { ConflictException } from '@nestjs/common';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';
import { CancelOpenChargesOnSettlementService } from './cancel-open-charges-on-settlement.service';

describe('CancelOpenChargesOnSettlementService', () => {
  const montar = (charges: Array<{ id: string; status: string; chargePlan?: { isDownPayment: boolean } }>) => {
    const chargesRepository = { findAllByNegotiationIdWithPayment: jest.fn().mockResolvedValue(charges) };
    const cancelCharge = { execute: jest.fn().mockResolvedValue({}) };
    const events = new RenegotiationEventsService();
    const service = new CancelOpenChargesOnSettlementService(chargesRepository as any, cancelCharge as any, events);
    service.onModuleInit();
    return { service, cancelCharge, events };
  };

  it('cancela só as cobranças em aberto (PENDING/PROCESSING); paga, cancelada, expirada ficam', async () => {
    const { service, cancelCharge } = montar([
      { id: 'boleto', status: 'PENDING' },
      { id: 'cartao', status: 'PROCESSING' },
      { id: 'paga', status: 'CONFIRMED' },
      { id: 'cancelada', status: 'CANCELLED' },
      { id: 'expirada', status: 'EXPIRED' },
    ]);

    const result = await service.cancelOpenCharges('neg-1');

    expect(cancelCharge.execute.mock.calls.map(([id]) => id)).toEqual(['boleto', 'cartao']);
    expect(result).toEqual({ cancelled: 2, failed: [] });
  });

  it('falha numa cobrança não impede as outras', async () => {
    const { service, cancelCharge } = montar([{ id: 'a', status: 'PENDING' }, { id: 'b', status: 'PENDING' }]);
    cancelCharge.execute.mockRejectedValueOnce(new Error('Asaas fora'));

    const result = await service.cancelOpenCharges('neg-1');

    expect(result).toEqual({ cancelled: 1, failed: [{ chargeId: 'a', error: 'Asaas fora' }] });
  });

  it('ciclo já cancelado em cascata (Cielo recorrente) não conta como falha', async () => {
    const { service, cancelCharge } = montar([{ id: 'c1', status: 'PENDING' }, { id: 'c2', status: 'PENDING' }]);
    cancelCharge.execute
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new ConflictException('Esta cobrança não pode mais ser cancelada.'));

    expect(await service.cancelOpenCharges('neg-1')).toEqual({ cancelled: 1, failed: [] });
  });

  it('roda quando a negociação é aprovada manualmente (evento)', async () => {
    const { cancelCharge, events } = montar([{ id: 'boleto', status: 'PENDING' }]);

    await events.emitSettledManually('neg-1');

    expect(cancelCharge.execute).toHaveBeenCalledWith('boleto');
  });

  it('entrada aprovada manualmente: cancela só a cobrança da entrada; parcelas futuras ficam', async () => {
    const { cancelCharge, events } = montar([
      { id: 'entrada', status: 'PENDING', chargePlan: { isDownPayment: true } },
      { id: 'parcela-1', status: 'PENDING', chargePlan: { isDownPayment: false } },
      { id: 'parcela-2', status: 'PENDING', chargePlan: { isDownPayment: false } },
    ]);

    await events.emitDownPaymentSettledManually('neg-1');

    expect(cancelCharge.execute.mock.calls.map(([id]) => id)).toEqual(['entrada']);
  });
});
