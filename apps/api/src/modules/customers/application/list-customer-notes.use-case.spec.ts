import { NotFoundException } from '@nestjs/common';
import { ListCustomerNotesUseCase } from './list-customer-notes.use-case';
import { CustomersRepository } from '../infra/customers.repository';

describe('ListCustomerNotesUseCase', () => {
  let repo: Partial<CustomersRepository>;
  let useCase: ListCustomerNotesUseCase;

  beforeEach(() => {
    repo = { findByIdScoped: jest.fn(), findNotesByCustomer: jest.fn().mockResolvedValue([{ id: 'note-1' }]) };
    useCase = new ListCustomerNotesUseCase(repo as CustomersRepository);
  });

  it('lista as notas sem checar visibilidade quando nenhum createdById é passado', async () => {
    const result = await useCase.execute('cst-1');

    expect(repo.findByIdScoped).not.toHaveBeenCalled();
    expect(result).toEqual([{ id: 'note-1' }]);
  });

  it('lança NotFoundException quando um OPERATOR tenta listar notas de cliente que não é visível pra ele (IDOR)', async () => {
    (repo.findByIdScoped as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('cst-1', 'usr-1')).rejects.toThrow(NotFoundException);
    expect(repo.findNotesByCustomer).not.toHaveBeenCalled();
  });

  it('lista as notas quando o cliente é visível pro operador', async () => {
    (repo.findByIdScoped as jest.Mock).mockResolvedValue({ id: 'cst-1' });

    const result = await useCase.execute('cst-1', 'usr-1');

    expect(result).toEqual([{ id: 'note-1' }]);
  });
});
