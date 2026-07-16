import { ListNegotiationChargePlansUseCase } from './list-negotiation-charge-plans.use-case';
import { NegotiationChargePlansRepository } from '../infra/negotiation-charge-plans.repository';

describe('ListNegotiationChargePlansUseCase', () => {
  let repo: Partial<NegotiationChargePlansRepository>;
  let useCase: ListNegotiationChargePlansUseCase;

  beforeEach(() => {
    repo = { findAllByNegotiationId: jest.fn() };
    useCase = new ListNegotiationChargePlansUseCase(repo as NegotiationChargePlansRepository);
  });

  it('repassa o negotiationId para o repositório', async () => {
    (repo.findAllByNegotiationId as jest.Mock).mockResolvedValue([]);

    await useCase.execute('neg-1');

    expect(repo.findAllByNegotiationId).toHaveBeenCalledWith('neg-1');
  });

  it('converte totalValue (Decimal) para number', async () => {
    (repo.findAllByNegotiationId as jest.Mock).mockResolvedValue([
      { id: 'plan-1', method: 'CREDIT_CARD', totalValue: { toString: () => '150.5' } as any, status: 'SKIPPED' },
    ]);

    const result = await useCase.execute('neg-1');

    expect(result).toEqual([expect.objectContaining({ id: 'plan-1', totalValue: 150.5, status: 'SKIPPED' })]);
  });
});
