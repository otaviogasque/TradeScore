import { GetCustomerPaymentsOverviewUseCase } from './get-customer-payments-overview.use-case';
import { PaymentsRepository as LegacyPaymentsRepository } from '../../payments/infra/payments.repository';
import { PaymentsRepository } from '../infra/payments.repository';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { NotFoundException } from '@nestjs/common';

const mockLegacyPaymentsRepo: Partial<LegacyPaymentsRepository> = {
  findAll: jest.fn(),
};

const mockPaymentsRepo: Partial<PaymentsRepository> = {
  findManyWithHistoryByCustomerId: jest.fn(),
};

const mockChargePlansRepo: Partial<NegotiationChargePlansRepository> = {
  findAllByCustomerId: jest.fn(),
};

const mockCustomersRepo: Partial<CustomersRepository> = {
  findByIdScoped: jest.fn(),
};

describe('GetCustomerPaymentsOverviewUseCase', () => {
  let useCase: GetCustomerPaymentsOverviewUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new GetCustomerPaymentsOverviewUseCase(
      mockLegacyPaymentsRepo as LegacyPaymentsRepository,
      mockPaymentsRepo as PaymentsRepository,
      mockChargePlansRepo as NegotiationChargePlansRepository,
      mockCustomersRepo as CustomersRepository,
    );
    (mockCustomersRepo.findByIdScoped as jest.Mock).mockResolvedValue({ id: 'cust-1' });
  });

  it('busca links, payments e charge-plans do cliente em paralelo, sem depender de negotiationId', async () => {
    (mockLegacyPaymentsRepo.findAll as jest.Mock).mockResolvedValue([{ id: 'link-1', negotiationId: 'neg-1' }]);
    (mockPaymentsRepo.findManyWithHistoryByCustomerId as jest.Mock).mockResolvedValue([]);
    (mockChargePlansRepo.findAllByCustomerId as jest.Mock).mockResolvedValue([]);

    await useCase.execute('cust-1');

    expect(mockLegacyPaymentsRepo.findAll).toHaveBeenCalledWith('cust-1');
    expect(mockPaymentsRepo.findManyWithHistoryByCustomerId).toHaveBeenCalledWith('cust-1');
    expect(mockChargePlansRepo.findAllByCustomerId).toHaveBeenCalledWith('cust-1');
  });

  it('achata charges de todos os payments, marcando o negotiationId de cada um e redigindo metadata', async () => {
    (mockLegacyPaymentsRepo.findAll as jest.Mock).mockResolvedValue([]);
    (mockChargePlansRepo.findAllByCustomerId as jest.Mock).mockResolvedValue([]);
    (mockPaymentsRepo.findManyWithHistoryByCustomerId as jest.Mock).mockResolvedValue([
      {
        id: 'pay-1',
        negotiationId: 'neg-1',
        charges: [{ id: 'charge-1', metadata: { cardToken: 'secreto', foo: 'bar' } }],
      },
      {
        id: 'pay-2',
        negotiationId: 'neg-2',
        charges: [{ id: 'charge-2', metadata: null }],
      },
    ]);

    const result = await useCase.execute('cust-1');

    expect(result.charges).toEqual([
      expect.objectContaining({ id: 'charge-1', negotiationId: 'neg-1', metadata: { foo: 'bar' } }),
      expect.objectContaining({ id: 'charge-2', negotiationId: 'neg-2', metadata: null }),
    ]);
    expect((result.charges[0].metadata as Record<string, unknown>).cardToken).toBeUndefined();
  });

  it('converte totalValue de Decimal pra number nos charge plans', async () => {
    (mockLegacyPaymentsRepo.findAll as jest.Mock).mockResolvedValue([]);
    (mockPaymentsRepo.findManyWithHistoryByCustomerId as jest.Mock).mockResolvedValue([]);
    (mockChargePlansRepo.findAllByCustomerId as jest.Mock).mockResolvedValue([
      { id: 'plan-1', negotiationId: 'neg-1', totalValue: { toString: () => '150.5' } },
    ]);

    const result = await useCase.execute('cust-1');

    expect(result.chargePlans).toEqual([expect.objectContaining({ id: 'plan-1', totalValue: 150.5 })]);
  });

  it('repassa links crus (sem transformação) — já vêm filtrados por cliente do repositório', async () => {
    const links = [{ id: 'link-1', negotiationId: 'neg-1' }, { id: 'link-2', negotiationId: 'neg-2' }];
    (mockLegacyPaymentsRepo.findAll as jest.Mock).mockResolvedValue(links);
    (mockPaymentsRepo.findManyWithHistoryByCustomerId as jest.Mock).mockResolvedValue([]);
    (mockChargePlansRepo.findAllByCustomerId as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute('cust-1');

    expect(result.links).toBe(links);
  });
});

/**
 * Regressao de 22/09/2026: a rota era @Roles('ADMIN','DEV','MANAGER') e o
 * operador levava 403 no extrato do proprio cliente, apesar de ser ele quem
 * emite a cobranca. Abriu para operador, mas escopada — os dois lados precisam
 * de teste, senao a correcao vira vazamento de carteira.
 */
describe('GetCustomerPaymentsOverviewUseCase — escopo do operador', () => {
  let useCase: GetCustomerPaymentsOverviewUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new GetCustomerPaymentsOverviewUseCase(
      mockLegacyPaymentsRepo as LegacyPaymentsRepository,
      mockPaymentsRepo as PaymentsRepository,
      mockChargePlansRepo as NegotiationChargePlansRepository,
      mockCustomersRepo as CustomersRepository,
    );
    (mockLegacyPaymentsRepo.findAll as jest.Mock).mockResolvedValue([]);
    (mockPaymentsRepo.findManyWithHistoryByCustomerId as jest.Mock).mockResolvedValue([]);
    (mockChargePlansRepo.findAllByCustomerId as jest.Mock).mockResolvedValue([]);
  });

  it('recusa cliente fora da carteira do operador, sem tocar nos repositorios', async () => {
    (mockCustomersRepo.findByIdScoped as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('cust-ALHEIO', 'op-1')).rejects.toThrow(NotFoundException);

    expect(mockLegacyPaymentsRepo.findAll).not.toHaveBeenCalled();
    expect(mockPaymentsRepo.findManyWithHistoryByCustomerId).not.toHaveBeenCalled();
    expect(mockChargePlansRepo.findAllByCustomerId).not.toHaveBeenCalled();
  });

  it('devolve o extrato do cliente da propria carteira', async () => {
    (mockCustomersRepo.findByIdScoped as jest.Mock).mockResolvedValue({ id: 'cust-1' });

    const r = await useCase.execute('cust-1', 'op-1');

    expect(mockCustomersRepo.findByIdScoped).toHaveBeenCalledWith('cust-1', 'op-1');
    expect(r).toEqual({ links: [], charges: [], chargePlans: [] });
  });

  // Gestor/admin chegam sem createdById e nao pagam a consulta extra.
  it('nao consulta escopo quando quem chama nao e operador', async () => {
    await useCase.execute('cust-1');

    expect(mockCustomersRepo.findByIdScoped).not.toHaveBeenCalled();
    expect(mockLegacyPaymentsRepo.findAll).toHaveBeenCalledWith('cust-1');
  });
});
