import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { toCustomerResponse } from '../domain/customer.entity';
import { resolveLateFeeConfig } from '../domain/late-fee-config';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';

@Injectable()
export class GetCustomerUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly settingsRepository: SettingsRepository,
  ) {}

  async execute(id: string) {
    const [customer, settings] = await Promise.all([
      this.customersRepository.findById(id),
      this.settingsRepository.findAll(),
    ]);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    return toCustomerResponse(customer, resolveLateFeeConfig(toSettingsMap(settings)));
  }
}
