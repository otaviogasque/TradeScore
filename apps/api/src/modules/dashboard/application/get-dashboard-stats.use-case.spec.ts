import { GetDashboardStatsUseCase } from './get-dashboard-stats.use-case';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';

const customer = (id: string, overrides: { titleStatus?: string; installmentStatus?: string; amount?: string; dueDate?: Date } = {}) => ({
  id,
  financialTitles: [
    {
      status: overrides.titleStatus ?? 'OPEN',
      isWrittenOff: false,
      installments: [
        {
          status: overrides.installmentStatus ?? 'PENDING',
          amount: overrides.amount ?? '100.00',
          dueDate: overrides.dueDate ?? new Date(),
        },
      ],
    },
  ],
});

const mockCustomersRepo: Partial<CustomersRepository> = {
  findAllForStats: jest.fn(),
};

const mockNegotiationsRepo: Partial<NegotiationsRepository> = {
  findForStats: jest.fn(),
};

const mockSettingsRepo: Partial<SettingsRepository> = {
  findAll: jest.fn(),
};

describe('GetDashboardStatsUseCase', () => {
  let useCase: GetDashboardStatsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([]);
    useCase = new GetDashboardStatsUseCase(
      mockCustomersRepo as CustomersRepository,
      mockNegotiationsRepo as NegotiationsRepository,
      new TtlCacheService(),
      mockSettingsRepo as SettingsRepository,
    );
  });

  it('passa o createdById para os dois repositórios (escopo OPERATOR)', async () => {
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    await useCase.execute('usr-operator-a');

    expect(mockCustomersRepo.findAllForStats).toHaveBeenCalledWith('usr-operator-a');
    expect(mockNegotiationsRepo.findForStats).toHaveBeenCalledWith('usr-operator-a', expect.any(Date));
  });

  it('conta o total de clientes ativos sobre TODA a base retornada, não uma página', async () => {
    // 150 clientes ativos — maior que qualquer cap de paginação (25/100) do
    // endpoint de listagem, provando que o agregado não depende dele.
    const customers = Array.from({ length: 150 }, (_, i) => customer(`cst-${i}`));
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue(customers);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.kpis.totalCustomers).toBe(150);
    expect(result.kpis.totalOpenAmount).toBe(150 * 100);
  });

  it('exclui clientes quitados/inativos da contagem e da soma de dívida', async () => {
    const customers = [
      customer('cst-active', { titleStatus: 'OPEN', installmentStatus: 'PENDING', amount: '200.00' }),
      customer('cst-negotiating', { titleStatus: 'IN_NEGOTIATION', installmentStatus: 'PENDING', amount: '300.00' }),
      customer('cst-paid', { titleStatus: 'PAID', installmentStatus: 'PAID', amount: '400.00' }),
      { id: 'cst-inactive', financialTitles: [] },
    ];
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue(customers);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.kpis.totalCustomers).toBe(2);
    expect(result.kpis.totalOpenAmount).toBe(200 + 300);
  });

  it('distribui a contagem de status sobre todos os clientes, incluindo quitados/inativos', async () => {
    const customers = [
      customer('cst-active', { titleStatus: 'OPEN' }),
      customer('cst-negotiating', { titleStatus: 'IN_NEGOTIATION' }),
      customer('cst-paid', { titleStatus: 'PAID', installmentStatus: 'PAID' }),
      { id: 'cst-inactive', financialTitles: [] },
    ];
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue(customers);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.statusDistribution).toEqual([
      { name: 'Inadimplente', value: 1, color: '#ef4444' },
      { name: 'Em Negociação', value: 1, color: '#f59e0b' },
      { name: 'Adimplente', value: 1, color: '#10b981' },
      { name: 'Inativo', value: 1, color: '#6b7280' },
    ]);
  });

  it('conta negociações ativas apenas nos status IN_PROGRESS/AGREED', async () => {
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([
      { status: 'IN_PROGRESS', amountRecovered: null, updatedAt: new Date() },
      { status: 'AGREED', amountRecovered: null, updatedAt: new Date() },
      { status: 'COMPLETED', amountRecovered: '500.00', updatedAt: new Date() },
    ]);

    const result = await useCase.execute();

    expect(result.kpis.activeNegotiations).toBe(2);
  });

  it('soma amountRecovered do mês atual em recoveredThisMonth', async () => {
    const now = new Date();
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([
      { status: 'COMPLETED', amountRecovered: '500.00', updatedAt: now },
      { status: 'COMPLETED', amountRecovered: '300.00', updatedAt: now },
    ]);

    const result = await useCase.execute();

    expect(result.kpis.recoveredThisMonth).toBe(800);
  });

  it('gera 6 pontos de chartData terminando no mês atual', async () => {
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.chartData).toHaveLength(6);
    const now = new Date();
    const expectedLastLabel = `${now.toLocaleDateString('pt-BR', { month: 'short' })}/${now.getFullYear().toString().slice(-2)}`;
    expect(result.chartData[5].month).toBe(expectedLastLabel);
  });

  it('cacheia: uma segunda chamada com o mesmo createdById não repete as consultas', async () => {
    (mockCustomersRepo.findAllForStats as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    await useCase.execute('usr-1');
    await useCase.execute('usr-1');

    expect(mockCustomersRepo.findAllForStats).toHaveBeenCalledTimes(1);
    expect(mockNegotiationsRepo.findForStats).toHaveBeenCalledTimes(1);
  });
});
