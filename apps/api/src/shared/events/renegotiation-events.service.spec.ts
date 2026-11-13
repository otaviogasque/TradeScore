import { RenegotiationEventsService } from './renegotiation-events.service';

describe('RenegotiationEventsService', () => {
  it('espera os ouvintes terminarem antes de resolver', async () => {
    const events = new RenegotiationEventsService();
    const ordem: string[] = [];
    events.onTermConfirmed(async (id) => {
      await new Promise((r) => setTimeout(r, 5));
      ordem.push(`liberou ${id}`);
    });

    await events.emitTermConfirmed('neg-1');
    ordem.push('respondeu');

    expect(ordem).toEqual(['liberou neg-1', 'respondeu']);
  });

  it('falha de um ouvinte não rejeita nem impede os outros', async () => {
    const events = new RenegotiationEventsService();
    const segundo = jest.fn().mockResolvedValue(undefined);
    events.onReceiptValidated(() => Promise.reject(new Error('gateway fora')));
    events.onReceiptValidated(segundo);

    await expect(events.emitReceiptValidated('neg-1')).resolves.toBeUndefined();
    expect(segundo).toHaveBeenCalledWith('neg-1');
  });

  it('cada evento chama só os seus ouvintes', async () => {
    const events = new RenegotiationEventsService();
    const termo = jest.fn().mockResolvedValue(undefined);
    const cobranca = jest.fn().mockResolvedValue(undefined);
    events.onTermConfirmed(termo);
    events.onChargeConfirmed(cobranca);

    await events.emitChargeConfirmed('charge-1');

    expect(cobranca).toHaveBeenCalledWith('charge-1');
    expect(termo).not.toHaveBeenCalled();
  });
});
