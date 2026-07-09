import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { CreateCustomerNoteDto } from '../presentation/create-customer-note.dto';

@Injectable()
export class CreateCustomerNoteUseCase {
  constructor(private readonly repo: CustomersRepository) {}

  async execute(customerId: string, userId: string, dto: CreateCustomerNoteDto) {
    const customer = await this.repo.findById(customerId);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    return this.repo.createNote({ customerId, userId, content: dto.content });
  }
}
