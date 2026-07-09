import { Injectable } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { toCustomerResponse } from '../domain/customer.entity';

@Injectable()
export class ListCustomersUseCase {
  constructor(private readonly customersRepository: CustomersRepository) {}

  async execute(search?: string, createdById?: string, page = 1, limit = 25) {
    const { data, total } = await this.customersRepository.findAll(search, createdById, page, limit);
    return {
      data: data.map(toCustomerResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
