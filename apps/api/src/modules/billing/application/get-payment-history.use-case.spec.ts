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
});
