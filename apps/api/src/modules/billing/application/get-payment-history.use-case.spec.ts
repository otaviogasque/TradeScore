import { NotFoundException } from '@nestjs/common';
import { GetPaymentHistoryUseCase } from './get-payment-history.use-case';
import { PaymentsRepository } from '../infra/payments.repository';

describe('GetPaymentHistoryUseCase', () => {
  let paymentsRepository: Partial<PaymentsRepository>;
  let useCase: GetPaymentHistoryUseCase;

  beforeEach(() => {
    paymentsRepository = { findWithHistory: jest.fn() };
    useCase = new GetPaymentHistoryUseCase(paymentsRepository as PaymentsRepository);
  });

  it('lança NotFoundException quando o pagamento não existe', async () => {
    (paymentsRepository.findWithHistory as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('payment-1')).rejects.toThrow(NotFoundException);
  });

  it('retorna o pagamento com charges e events quando ele existe', async () => {
    const payment = { id: 'payment-1', charges: [], events: [] };
    (paymentsRepository.findWithHistory as jest.Mock).mockResolvedValue(payment);

    const result = await useCase.execute('payment-1');

    expect(result).toEqual(payment);
  });

  it('nunca devolve o cardToken da Cielo (recorrência) na metadata de nenhuma charge', async () => {
    const payment = {
      id: 'payment-1',
      events: [],
      charges: [
        { id: 'charge-1', metadata: { totalCycles: 3, cycleIndex: 1, cardToken: 'token-abc' } },
        { id: 'charge-2', metadata: { description: 'boleto' } },
      ],
    };
    (paymentsRepository.findWithHistory as jest.Mock).mockResolvedValue(payment);

    const result = await useCase.execute('payment-1');

    expect(result.charges[0].metadata).toEqual({ totalCycles: 3, cycleIndex: 1 });
    expect(result.charges[1].metadata).toEqual({ description: 'boleto' });
  });

  it('redige campos sensíveis no payload dos events antes de devolver', async () => {
    const payment = {
      id: 'payment-1',
      charges: [],
      events: [
        { id: 'evt-1', type: 'GATEWAY_WEBHOOK', payload: { CreditCard: { CardNumber: '4551870000000183', SecurityCode: '123' } } },
        { id: 'evt-2', type: 'GATEWAY_WEBHOOK', payload: null },
      ],
    };
    (paymentsRepository.findWithHistory as jest.Mock).mockResolvedValue(payment);

    const result = await useCase.execute('payment-1');

    expect(result.events[0].payload).toEqual({
      CreditCard: { CardNumber: '[REDACTED]', SecurityCode: '[REDACTED]' },
    });
    expect(result.events[1].payload).toBeNull();
  });
});
