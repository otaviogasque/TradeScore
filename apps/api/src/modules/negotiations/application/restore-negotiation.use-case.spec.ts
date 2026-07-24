import { NotFoundException } from '@nestjs/common';
import { RestoreNegotiationUseCase } from './restore-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

describe('RestoreNegotiationUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let useCase: RestoreNegotiationUseCase;

  beforeEach(() => {
    negotiationsRepository = {
      findByIdIncludingDeleted: jest.fn(),
      restoreAndRecoverInstallments: jest.fn(),
    };
    useCase = new RestoreNegotiationUseCase(negotiationsRepository as NegotiationsRepository);
  });

  it('lança NotFoundException quando a negociação não existe (nem descartada)', async () => {
    (negotiationsRepository.findByIdIncludingDeleted as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1')).rejects.toThrow(NotFoundException);
    expect(negotiationsRepository.restoreAndRecoverInstallments).not.toHaveBeenCalled();
  });

  it('restaura a negociação (zera deletedAt) e recobre as parcelas', async () => {
    (negotiationsRepository.findByIdIncludingDeleted as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      deletedAt: new Date(),
    });
    (negotiationsRepository.restoreAndRecoverInstallments as jest.Mock).mockResolvedValue({
      id: 'neg-1',
      status: 'PENDING',
      deletedAt: null,
    });

    const result = await useCase.execute('neg-1');

    expect(negotiationsRepository.restoreAndRecoverInstallments).toHaveBeenCalledWith('neg-1');
    expect(result.deletedAt).toBeNull();
  });
});
