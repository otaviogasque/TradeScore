import { ListDiscardedNegotiationsUseCase } from './list-discarded-negotiations.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

describe('ListDiscardedNegotiationsUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let useCase: ListDiscardedNegotiationsUseCase;

  beforeEach(() => {
    negotiationsRepository = { findAllDiscarded: jest.fn().mockResolvedValue([]) };
    useCase = new ListDiscardedNegotiationsUseCase(negotiationsRepository as NegotiationsRepository);
  });

  it('repassa o customerId opcional para o repositório', async () => {
    await useCase.execute('customer-1');

    expect(negotiationsRepository.findAllDiscarded).toHaveBeenCalledWith('customer-1');
  });

  it('mapeia as negociações descartadas pelo mesmo formato de resposta público', async () => {
    (negotiationsRepository.findAllDiscarded as jest.Mock).mockResolvedValue([
      { id: 'neg-1', status: 'PENDING', deletedAt: new Date('2026-07-15') },
    ]);

    const result = await useCase.execute();

    expect(result).toEqual([expect.objectContaining({ id: 'neg-1', status: 'pendente' })]);
  });
});
