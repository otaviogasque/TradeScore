import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { UpdateCustomerDto } from '../presentation/update-customer.dto';
import { toCustomerResponse } from '../domain/customer.entity';
import { resolveLateFeeConfig } from '../domain/late-fee-config';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';

@Injectable()
export class UpdateCustomerUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly cache: TtlCacheService,
    private readonly settingsRepository: SettingsRepository,
  ) {}

  async execute(id: string, dto: UpdateCustomerDto) {
    const existing = await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');

    const [customer, settings] = await Promise.all([
      this.customersRepository.update(id, { ...dto }),
      this.settingsRepository.findAll(),
    ]);
    this.cache.invalidate('customers-all');
    this.cache.invalidate('dashboard-stats');
    return toCustomerResponse(customer, resolveLateFeeConfig(toSettingsMap(settings)));
  }
}
