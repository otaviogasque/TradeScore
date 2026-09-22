import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';

@Injectable()
export class DeleteCustomerUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly cache: TtlCacheService,
    private readonly sharedCache: SharedCacheService,
  ) {}

  async execute(id: string): Promise<void> {
    const existing = await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');
    await this.customersRepository.softDelete(id);
    this.cache.invalidate('customers-all');
    // `void`: invalidar cache nao pode atrasar nem derrubar a mutacao que
    // acabou de ser gravada (o servico ja engole e loga os proprios erros).
    void this.sharedCache.invalidate('dashboard-stats');
  }
}
