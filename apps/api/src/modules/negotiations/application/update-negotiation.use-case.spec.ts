import { UpdateNegotiationUseCase } from './update-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

/**
 * O que estes testes seguram e a devolucao ao BigQuery em TODA mudanca de
 * status. Ate 23/09/2026 so o acordo voltava; um PUT que cancelasse ou
 * reabrisse a negociacao deixava o BigQuery com o estado anterior.
 */
describe('UpdateNegotiationUseCase — devolucao ao BigQuery', () => {
  let repo: { findById: jest.Mock; update: jest.Mock };
  let sideEffects: { handle: jest.Mock };
  let enqueue: { execute: jest.Mock };
  let useCase: UpdateNegotiationUseCase;

  const comStatus = (status: string) => {
    repo.findById.mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS', customer: { name: 'Maria' } });
    repo.update.mockResolvedValue({ id: 'neg-1', status });
  };

  beforeEach(() => {
    repo = { findById: jest.fn(), update: jest.fn() };
    sideEffects = { handle: jest.fn().mockResolvedValue(undefined) };
    enqueue = { execute: jest.fn().mockResolvedValue(undefined) };
    useCase = new UpdateNegotiationUseCase(
      repo as unknown as NegotiationsRepository,
      sideEffects as unknown as NegotiationCompletionSideEffectsService,
      enqueue as unknown as EnqueueNegotiationStatusUseCase,
    );
  });

  // O side effect de conclusao ja enfileira; chamar os dois duplicaria a linha.
  it('acordo passa pelo side effect de conclusao, e so por ele', async () => {
    comStatus('AGREED');

    await useCase.execute('neg-1', { status: 'acordado' } as any);

    expect(sideEffects.handle).toHaveBeenCalled();
    expect(enqueue.execute).not.toHaveBeenCalled();
  });

  it.each([
    ['cancelado', 'CANCELLED'],
    ['em_andamento', 'IN_PROGRESS'],
    ['pendente', 'PENDING'],
  ])('mudanca para %s e devolvida', async (dtoStatus, prismaStatus) => {
    comStatus(prismaStatus);

    await useCase.execute('neg-1', { status: dtoStatus } as any);

    expect(enqueue.execute).toHaveBeenCalledWith('neg-1');
    expect(sideEffects.handle).not.toHaveBeenCalled();
  });

  // Editar observacao, valor proposto etc. nao muda nada do que o BigQuery mostra.
  it('edicao sem mudanca de status nao devolve nada', async () => {
    comStatus('IN_PROGRESS');

    await useCase.execute('neg-1', { notes: 'ligar amanha' } as any);

    expect(enqueue.execute).not.toHaveBeenCalled();
    expect(sideEffects.handle).not.toHaveBeenCalled();
  });
});
