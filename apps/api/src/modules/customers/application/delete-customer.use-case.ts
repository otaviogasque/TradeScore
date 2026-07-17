import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

@Injectable()
export class DeleteCustomerUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(id: string): Promise<void> {
    const existing = await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');
    await this.customersRepository.softDelete(id);
    this.cache.invalidate('customers-all');
    this.cache.invalidate('dashboard-stats');
  }
}
