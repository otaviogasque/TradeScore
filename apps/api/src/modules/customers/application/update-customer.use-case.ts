import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { UpdateCustomerDto } from '../presentation/update-customer.dto';
import { toCustomerResponse } from '../domain/customer.entity';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

@Injectable()
export class UpdateCustomerUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(id: string, dto: UpdateCustomerDto) {
    const existing = await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');

    const customer = await this.customersRepository.update(id, { ...dto });
    this.cache.invalidate('customers-all');
    this.cache.invalidate('dashboard-stats');
    return toCustomerResponse(customer);
  }
}
