import { NotFoundException } from '@nestjs/common';
import { ListNegotiationNotesUseCase } from './list-negotiation-notes.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

describe('ListNegotiationNotesUseCase', () => {
  let repo: Partial<NegotiationsRepository>;
  let useCase: ListNegotiationNotesUseCase;

  beforeEach(() => {
    repo = { findById: jest.fn(), findNotesByNegotiationId: jest.fn().mockResolvedValue([{ id: 'note-1' }]) };
    useCase = new ListNegotiationNotesUseCase(repo as NegotiationsRepository);
  });

  it('lista as notas sem checar dono quando nenhum createdById é passado', async () => {
    const result = await useCase.execute('neg-1');

    expect(repo.findById).not.toHaveBeenCalled();
    expect(result).toEqual([{ id: 'note-1' }]);
  });

  it('lança NotFoundException quando um OPERATOR tenta listar notas de negociação de outro operador (IDOR)', async () => {
    (repo.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-outro' });

    await expect(useCase.execute('neg-1', 'usr-1')).rejects.toThrow(NotFoundException);
    expect(repo.findNotesByNegotiationId).not.toHaveBeenCalled();
  });

  it('lista as notas quando o createdById bate com o dono da negociação', async () => {
    (repo.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-1' });

    const result = await useCase.execute('neg-1', 'usr-1');

    expect(result).toEqual([{ id: 'note-1' }]);
  });
});
