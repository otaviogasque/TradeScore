import { NotFoundException } from '@nestjs/common';
import { CreateCustomerNoteUseCase } from './create-customer-note.use-case';
import { CustomersRepository } from '../infra/customers.repository';

describe('CreateCustomerNoteUseCase', () => {
  let repo: Partial<CustomersRepository>;
  let useCase: CreateCustomerNoteUseCase;

  beforeEach(() => {
    repo = {
      findByIdScoped: jest.fn(),
      createNote: jest.fn().mockResolvedValue({ id: 'note-1' }),
    };
    useCase = new CreateCustomerNoteUseCase(repo as CustomersRepository);
  });

  it('lança NotFoundException quando o cliente não existe/não é visível', async () => {
    (repo.findByIdScoped as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('cst-1', 'usr-autor', { content: 'nota' })).rejects.toThrow(NotFoundException);
    expect(repo.createNote).not.toHaveBeenCalled();
  });

  it('lança NotFoundException quando um OPERATOR tenta anotar em cliente que não é visível pra ele (IDOR)', async () => {
    (repo.findByIdScoped as jest.Mock).mockResolvedValue(null);

    await expect(useCase.execute('cst-1', 'usr-1', { content: 'nota' }, 'usr-1')).rejects.toThrow(NotFoundException);
    expect(repo.findByIdScoped).toHaveBeenCalledWith('cst-1', 'usr-1');
  });

  it('cria a nota quando o cliente é visível', async () => {
    (repo.findByIdScoped as jest.Mock).mockResolvedValue({ id: 'cst-1' });

    await useCase.execute('cst-1', 'usr-autor', { content: 'nota' });

    expect(repo.createNote).toHaveBeenCalledWith({ customerId: 'cst-1', userId: 'usr-autor', content: 'nota' });
  });
});
