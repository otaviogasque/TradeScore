import { NotFoundException } from '@nestjs/common';
import { DeleteNegotiationUseCase } from './delete-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

describe('DeleteNegotiationUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let useCase: DeleteNegotiationUseCase;

  beforeEach(() => {
    negotiationsRepository = {
      findById: jest.fn(),
      softDeleteAndRevertInstallments: jest.fn(),
    };
    useCase = new DeleteNegotiationUseCase(negotiationsRepository as NegotiationsRepository);
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1')).rejects.toThrow(NotFoundException);
    expect(negotiationsRepository.softDeleteAndRevertInstallments).not.toHaveBeenCalled();
  });

  it('exclui a negociação revertendo as parcelas cobertas (não só marca deletedAt)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS' });

    await useCase.execute('neg-1');

    expect(negotiationsRepository.softDeleteAndRevertInstallments).toHaveBeenCalledWith('neg-1');
  });
});
