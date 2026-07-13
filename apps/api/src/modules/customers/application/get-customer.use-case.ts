import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { toCustomerResponse } from '../domain/customer.entity';

@Injectable()
export class GetCustomerUseCase {
  constructor(private readonly customersRepository: CustomersRepository) {}

  async execute(id: string) {
    const customer = await this.customersRepository.findById(id);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    return toCustomerResponse(customer);
  }
}
