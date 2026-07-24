import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';

@Injectable()
export class ListCustomerNotesUseCase {
  constructor(private readonly repo: CustomersRepository) {}

  // createdById: quando informado (OPERATOR), exige que o cliente seja visível
  // pra esse operador (mesma regra do GetCustomerUseCase) antes de listar notas.
  async execute(customerId: string, createdById?: string) {
    if (createdById) {
      const customer = await this.repo.findByIdScoped(customerId, createdById);
      if (!customer) throw new NotFoundException('Cliente não encontrado');
    }
    return this.repo.findNotesByCustomer(customerId);
  }
}
