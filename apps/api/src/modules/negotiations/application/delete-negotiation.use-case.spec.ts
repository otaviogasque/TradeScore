import { NotFoundException } from '@nestjs/common';
import { DeleteNegotiationUseCase } from './delete-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

describe('DeleteNegotiationUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let enqueue: { execute: jest.Mock };
  let useCase: DeleteNegotiationUseCase;

  beforeEach(() => {
    negotiationsRepository = {
      findById: jest.fn(),
      softDeleteAndRevertInstallments: jest.fn(),
    };
    enqueue = { execute: jest.fn().mockResolvedValue(undefined) };
    useCase = new DeleteNegotiationUseCase(
      negotiationsRepository as NegotiationsRepository,
      enqueue as unknown as EnqueueNegotiationStatusUseCase,
    );
  });

  // A exclusao e soft-delete; o snapshot devolve DELETED para o BigQuery nao
  // seguir mostrando a negociacao como ativa sobre parcelas ja reabertas.
  it('devolve a exclusao ao BigQuery DEPOIS de reverter as parcelas', async () => {
    const ordem: string[] = [];
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS' });
    (negotiationsRepository.softDeleteAndRevertInstallments as jest.Mock).mockImplementation(async () => { ordem.push('reverte'); });
    enqueue.execute.mockImplementation(async () => { ordem.push('devolve'); });

    await useCase.execute('neg-1');

    expect(ordem).toEqual(['reverte', 'devolve']);
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1')).rejects.toThrow(NotFoundException);
    expect(negotiationsRepository.softDeleteAndRevertInstallments).not.toHaveBeenCalled();
    expect(enqueue.execute).not.toHaveBeenCalled();
  });

  it('exclui a negociação revertendo as parcelas cobertas (não só marca deletedAt)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS' });

    await useCase.execute('neg-1');

    expect(negotiationsRepository.softDeleteAndRevertInstallments).toHaveBeenCalledWith('neg-1');
  });
});
