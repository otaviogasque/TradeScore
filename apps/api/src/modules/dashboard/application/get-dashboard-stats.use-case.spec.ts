import { GetDashboardStatsUseCase } from './get-dashboard-stats.use-case';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';

/**
 * Uma linha como `findStatsAggregated` devolve: o banco ja resolveu as flags de
 * status e somou o openAmount. Os casos abaixo continuam falando em "titulo
 * OPEN / parcela PENDING" porque e a linguagem do dominio — a traducao para as
 * flags esta aqui, num lugar so.
 *
 * A conta de multa e juros nao e exercitada nestes testes de proposito: ela
 * vive no SQL agora, e quem a confere contra a implementacao original em JS e
 * `scripts/comparar-dashboard.js`, sobre a base real. Mock nenhum provaria isso.
 */
const customer = (
  id: string,
  overrides: { titleStatus?: string; installmentStatus?: string; amount?: string; dueDate?: Date; emDia?: boolean } = {},
) => {
  const titleStatus = overrides.titleStatus ?? 'OPEN';
  const installmentStatus = overrides.installmentStatus ?? 'PENDING';
  const aberta = installmentStatus === 'PENDING' || installmentStatus === 'OVERDUE';
  return {
    id,
    temNegociacao: titleStatus === 'IN_NEGOTIATION',
    temAtivo: titleStatus === 'OPEN' || titleStatus === 'PARTIALLY_PAID',
    // Título aberto é inadimplente por padrão; `emDia` = só parcelas a vencer.
    temVencido: (titleStatus === 'OPEN' || titleStatus === 'PARTIALLY_PAID') && !overrides.emDia,
    temTitulo: true,
    openAmount: aberta ? Number(overrides.amount ?? '100.00') : 0,
    oldestOverdueDueDate: installmentStatus === 'OVERDUE' ? (overrides.dueDate ?? new Date()) : null,
  };
};

/** Cliente sem nenhum titulo — o SQL devolve a linha com as flags em false. */
const customerSemTitulo = (id: string) => ({
  id,
  temNegociacao: false,
  temAtivo: false,
  temVencido: false,
  temTitulo: false,
  openAmount: 0,
  oldestOverdueDueDate: null,
});

const mockCustomersRepo: Partial<CustomersRepository> = {
  findStatsAggregated: jest.fn(),
};

const mockNegotiationsRepo: Partial<NegotiationsRepository> = {
  findForStats: jest.fn(),
};

const mockSettingsRepo: Partial<SettingsRepository> = {
  findAll: jest.fn(),
};

/**
 * Reproduz o getOrSet do SharedCacheService usando so o nivel em memoria: o
 * nivel compartilhado (tabela shared_cache) tem testes proprios.
 */
function novoCacheFake(): SharedCacheService {
  const local = new TtlCacheService();
  return {
    getOrSet: (key: string, ttl: number, factory: () => Promise<any>) => local.getOrSet(key, ttl, factory),
    invalidate: async (prefix: string) => local.invalidate(prefix),
  } as unknown as SharedCacheService;
}

describe('GetDashboardStatsUseCase', () => {
  let useCase: GetDashboardStatsUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    (mockSettingsRepo.findAll as jest.Mock).mockResolvedValue([]);
    useCase = new GetDashboardStatsUseCase(
      mockCustomersRepo as CustomersRepository,
      mockNegotiationsRepo as NegotiationsRepository,
      // Cache compartilhado de verdade seria uma ida ao banco; aqui interessa o
      // contrato getOrSet (calcula uma vez, reusa depois), entao o nivel local
      // sozinho ja exercita o que estes testes medem.
      novoCacheFake(),
      mockSettingsRepo as SettingsRepository,
    );
  });

  it('passa o createdById para os dois repositórios (escopo OPERATOR)', async () => {
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    await useCase.execute('usr-operator-a');

    // A consulta agregada recebe config de juros, o instante do calculo e o escopo.
    expect(mockCustomersRepo.findStatsAggregated).toHaveBeenCalledWith(
      expect.objectContaining({ penaltyPercent: expect.any(Number) }),
      expect.any(Date),
      'usr-operator-a',
    );
    expect(mockNegotiationsRepo.findForStats).toHaveBeenCalledWith('usr-operator-a', expect.any(Date));
  });

  it('conta o total de clientes ativos sobre TODA a base retornada, não uma página', async () => {
    // 150 clientes ativos — maior que qualquer cap de paginação (25/100) do
    // endpoint de listagem, provando que o agregado não depende dele.
    const customers = Array.from({ length: 150 }, (_, i) => customer(`cst-${i}`));
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue(customers);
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
      customerSemTitulo('cst-inactive'),
    ];
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue(customers);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.kpis.totalCustomers).toBe(2);
    expect(result.kpis.totalOpenAmount).toBe(200 + 300);
  });

  it('distribui a contagem de status sobre todos os clientes, incluindo quitados/inativos', async () => {
    const customers = [
      customer('cst-active', { titleStatus: 'OPEN' }),
      customer('cst-negotiating', { titleStatus: 'IN_NEGOTIATION' }),
      customer('cst-em-dia', { titleStatus: 'OPEN', emDia: true }),
      customer('cst-paid', { titleStatus: 'PAID', installmentStatus: 'PAID' }),
      customerSemTitulo('cst-inactive'),
    ];
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue(customers);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.statusDistribution).toEqual([
      { name: 'Inadimplente', value: 1, color: '#ef4444' },
      { name: 'Em Negociação', value: 1, color: '#f59e0b' },
      { name: 'Em dia', value: 1, color: '#3b82f6' },
      { name: 'Adimplente', value: 1, color: '#10b981' },
      { name: 'Inativo', value: 1, color: '#6b7280' },
    ]);
  });

  it('aluno em dia (título aberto sem nada vencido) não entra no total de inadimplentes', async () => {
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue([
      customer('cst-active', { titleStatus: 'OPEN', amount: '100.00' }),
      customer('cst-em-dia', { titleStatus: 'OPEN', installmentStatus: 'PAID', emDia: true }),
    ]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.kpis.totalCustomers).toBe(1);
    expect(result.kpis.totalOpenAmount).toBe(100);
  });

  it('conta negociações ativas apenas nos status IN_PROGRESS/AGREED', async () => {
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue([]);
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
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([
      { status: 'COMPLETED', amountRecovered: '500.00', updatedAt: now },
      { status: 'COMPLETED', amountRecovered: '300.00', updatedAt: now },
    ]);

    const result = await useCase.execute();

    expect(result.kpis.recoveredThisMonth).toBe(800);
  });

  it('gera 6 pontos de chartData terminando no mês atual', async () => {
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    const result = await useCase.execute();

    expect(result.chartData).toHaveLength(6);
    const now = new Date();
    const expectedLastLabel = `${now.toLocaleDateString('pt-BR', { month: 'short' })}/${now.getFullYear().toString().slice(-2)}`;
    expect(result.chartData[5].month).toBe(expectedLastLabel);
  });

  it('cacheia: uma segunda chamada com o mesmo createdById não repete as consultas', async () => {
    (mockCustomersRepo.findStatsAggregated as jest.Mock).mockResolvedValue([]);
    (mockNegotiationsRepo.findForStats as jest.Mock).mockResolvedValue([]);

    await useCase.execute('usr-1');
    await useCase.execute('usr-1');

    expect(mockCustomersRepo.findStatsAggregated).toHaveBeenCalledTimes(1);
    expect(mockNegotiationsRepo.findForStats).toHaveBeenCalledTimes(1);
  });
});
