import { ListPaymentsUseCase } from './list-payments.use-case';
import { PaymentsRepository } from '../infra/payments.repository';

describe('ListPaymentsUseCase', () => {
  let paymentsRepository: Partial<PaymentsRepository>;
  let useCase: ListPaymentsUseCase;

  beforeEach(() => {
    paymentsRepository = {
      findMany: jest.fn().mockResolvedValue({ data: [{ id: 'payment-1' }], total: 1 }),
    };
    useCase = new ListPaymentsUseCase(paymentsRepository as PaymentsRepository);
  });

  it('usa page=1 e limit=25 por padrão', async () => {
    const result = await useCase.execute();

    expect(paymentsRepository.findMany).toHaveBeenCalledWith({}, { skip: 0, take: 25 });
    expect(result).toEqual({ data: [{ id: 'payment-1' }], total: 1, page: 1, limit: 25 });
  });

  it('filtra por customerId, negotiationId e status, paginando corretamente', async () => {
    await useCase.execute({ customerId: 'customer-1', negotiationId: 'negotiation-1', status: 'CONFIRMED', page: 2, limit: 10 });

    expect(paymentsRepository.findMany).toHaveBeenCalledWith(
      { customerId: 'customer-1', negotiationId: 'negotiation-1', status: 'CONFIRMED' },
      { skip: 10, take: 10 },
    );
  });
});
