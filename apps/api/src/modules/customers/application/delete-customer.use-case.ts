import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';

@Injectable()
export class DeleteCustomerUseCase {
  constructor(private readonly customersRepository: CustomersRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');
    await this.customersRepository.softDelete(id);
  }
}
