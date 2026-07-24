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

  // createdById: quando informado (OPERATOR), restringe a visibilidade à mesma
  // regra do findAll — evita IDOR (acessar via UUID direto um cliente que só
  // outro operador está negociando).
  async execute(id: string, createdById?: string) {
    const [customer, settings] = await Promise.all([
      this.customersRepository.findByIdScoped(id, createdById),
      this.settingsRepository.findAll(),
    ]);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    return toCustomerResponse(customer, resolveLateFeeConfig(toSettingsMap(settings)));
  }
}
