import { NotFoundException } from '@nestjs/common';
import { GetNegotiationUseCase } from './get-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

describe('GetNegotiationUseCase', () => {
  let negotiationsRepository: Partial<NegotiationsRepository>;
  let useCase: GetNegotiationUseCase;

  beforeEach(() => {
    negotiationsRepository = { findById: jest.fn() };
    useCase = new GetNegotiationUseCase(negotiationsRepository as NegotiationsRepository);
  });

  it('lança NotFoundException quando a negociação não existe', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('neg-1')).rejects.toThrow(NotFoundException);
  });

  it('retorna a negociação quando nenhum createdById é passado (ADMIN/DEV/MANAGER)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-outro' });

    const result = await useCase.execute('neg-1');

    expect(result.id).toBe('neg-1');
  });

  it('retorna a negociação quando createdById é passado e bate com o dono', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-1' });

    const result = await useCase.execute('neg-1', 'usr-1');

    expect(result.id).toBe('neg-1');
  });

  it('lança NotFoundException (não Forbidden) quando um OPERATOR tenta acessar negociação de outro operador (IDOR)', async () => {
    (negotiationsRepository.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-outro' });

    await expect(useCase.execute('neg-1', 'usr-1')).rejects.toThrow(NotFoundException);
  });
});
