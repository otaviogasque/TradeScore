import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { UpdateCustomerDto } from '../presentation/update-customer.dto';
import { toCustomerResponse } from '../domain/customer.entity';

@Injectable()
export class UpdateCustomerUseCase {
  constructor(private readonly customersRepository: CustomersRepository) {}

  async execute(id: string, dto: UpdateCustomerDto) {
    const existing = await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');

    const customer = await this.customersRepository.update(id, { ...dto });
    return toCustomerResponse(customer);
  }
}
