import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { CreateCustomerNoteDto } from '../presentation/create-customer-note.dto';

@Injectable()
export class CreateCustomerNoteUseCase {
  constructor(private readonly repo: CustomersRepository) {}

  // scopeToCreatedById: quando informado (OPERATOR), exige que o cliente seja
  // visível pra esse operador (mesma regra do GetCustomerUseCase) antes de
  // permitir criar nota — evita anotar em cliente de outro operador via UUID direto.
  async execute(customerId: string, userId: string, dto: CreateCustomerNoteDto, scopeToCreatedById?: string) {
    const customer = await this.repo.findByIdScoped(customerId, scopeToCreatedById);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    return this.repo.createNote({ customerId, userId, content: dto.content });
  }
}
