import { GetCommissionsUseCase } from './get-commissions.use-case';
import { CommissionsRepository } from '../infra/commissions.repository';
import { DEFAULT_COMMISSION_CONFIG } from '../domain/commission-policy';

const neg = (o: any) => ({
  id: 'n1', createdById: 'alice', createdAt: new Date('2026-08-15'), amountRecovered: 10000,
  createdBy: { id: o.createdById ?? 'alice', name: o.name ?? 'Alice' },
  coveredInstallments: [{ installment: { dueDate: new Date('2026-07-01') } }], // 45 dias -> 11%
  ...o,
});

describe('GetCommissionsUseCase', () => {
  let repo: Record<string, jest.Mock>;
  let useCase: GetCommissionsUseCase;

  beforeEach(() => {
    repo = {
      findAllNegotiationsSettled: jest.fn(),
      getConfig: jest.fn().mockResolvedValue({ ...DEFAULT_COMMISSION_CONFIG, partnerUserId: 'simone' }),
      findCommissionsByNegotiationIds: jest.fn().mockResolvedValue([]),
      findUserNames: jest.fn().mockResolvedValue([{ id: 'simone', name: 'Simone' }]),
    };
    useCase = new GetCommissionsUseCase(repo as unknown as CommissionsRepository);
  });

  it('divide a comissão: quem negociou e a dupla aparecem cada um com a sua parte', async () => {
    repo.findAllNegotiationsSettled.mockResolvedValue([
      neg({}),
      neg({ id: 'n2', createdById: 'vinicius', name: 'Vinícius', amountRecovered: 1000 }),
    ]);

    const result = await useCase.execute();
    const por = Object.fromEntries(result.map((r) => [r.userName, r]));

    expect(por.Alice).toMatchObject({ totalNegotiations: 1, totalRecovered: 10000, ownCommission: 199.98, partnerCommission: 0, commission: 199.98, effectiveRate: 11 });
    expect(por['Vinícius']).toMatchObject({ ownCommission: 20, commission: 20 });
    // 900,02 da Alice + 90 do Vinícius.
    expect(por.Simone).toMatchObject({ totalNegotiations: 0, ownCommission: 0, partnerCommission: 990.02, commission: 990.02 });
  });

  it('filtro por usuário inclui o que a dupla ganhou nas negociações dos outros', async () => {
    repo.findAllNegotiationsSettled.mockResolvedValue([neg({})]);

    const result = await useCase.execute(undefined, undefined, 'simone');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ userId: 'simone', commission: 900.02 });
  });

  it('usa a fotografia gravada no acordo, não a configuração atual', async () => {
    repo.findAllNegotiationsSettled.mockResolvedValue([neg({})]);
    repo.findCommissionsByNegotiationIds.mockResolvedValue([
      { negotiationId: 'n1', rate: 2, daysOverdue: 20, partnerId: null, negotiatorShare: 100 },
    ]);

    const [alice] = await useCase.execute();

    expect(alice).toMatchObject({ commission: 200, partnerCommission: 0 });
  });
});
