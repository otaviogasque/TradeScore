import { NotFoundException } from '@nestjs/common';
import { CreateNegotiationNoteUseCase } from './create-negotiation-note.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';

describe('CreateNegotiationNoteUseCase', () => {
  let repo: Partial<NegotiationsRepository>;
  let useCase: CreateNegotiationNoteUseCase;

  beforeEach(() => {
    repo = { findById: jest.fn(), createNote: jest.fn().mockResolvedValue({ id: 'note-1' }) };
    useCase = new CreateNegotiationNoteUseCase(repo as NegotiationsRepository);
  });

  it('cria a nota sem checar dono quando nenhum scopeToCreatedById é passado (ADMIN/DEV/MANAGER)', async () => {
    await useCase.execute('neg-1', 'usr-autor', 'conteúdo');

    expect(repo.findById).not.toHaveBeenCalled();
    expect(repo.createNote).toHaveBeenCalledWith('neg-1', 'usr-autor', 'conteúdo');
  });

  it('lança NotFoundException quando um OPERATOR tenta anotar em negociação de outro operador (IDOR)', async () => {
    (repo.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-outro' });

    await expect(useCase.execute('neg-1', 'usr-1', 'conteúdo', 'usr-1')).rejects.toThrow(NotFoundException);
    expect(repo.createNote).not.toHaveBeenCalled();
  });

  it('cria a nota quando o scopeToCreatedById bate com o dono da negociação', async () => {
    (repo.findById as jest.Mock).mockResolvedValue({ id: 'neg-1', createdById: 'usr-1' });

    await useCase.execute('neg-1', 'usr-1', 'conteúdo', 'usr-1');

    expect(repo.createNote).toHaveBeenCalledWith('neg-1', 'usr-1', 'conteúdo');
  });
});
