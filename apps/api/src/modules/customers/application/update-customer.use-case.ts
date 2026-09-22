import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { UpdateCustomerDto } from '../presentation/update-customer.dto';
import { toCustomerResponse } from '../domain/customer.entity';
import { resolveLateFeeConfig } from '../domain/late-fee-config';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';

@Injectable()
export class UpdateCustomerUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly cache: TtlCacheService,
    private readonly sharedCache: SharedCacheService,
    private readonly settingsRepository: SettingsRepository,
  ) {}

  /**
   * `operatorId` vem preenchido só para OPERATOR.
   *
   * Até 22/09/2026 o PUT era @Roles('ADMIN','DEV','MANAGER'): o operador
   * cadastrava o cliente e precisava de um gestor para corrigir uma letra do
   * nome que ele mesmo digitou. Liberado, mas pelo escopo de posse
   * (`findByIdOwnedBy`) e não pelo de leitura — o de leitura inclui a carteira
   * livre, que são os inadimplentes importados, e daria a qualquer operador o
   * cadastro de quase toda a base.
   */
  async execute(id: string, dto: UpdateCustomerDto, operatorId?: string) {
    const existing = operatorId
      ? await this.customersRepository.findByIdOwnedBy(id, operatorId)
      : await this.customersRepository.findById(id);
    if (!existing) throw new NotFoundException('Cliente não encontrado');

    const [customer, settings] = await Promise.all([
      this.customersRepository.update(id, { ...dto }),
      this.settingsRepository.findAll(),
    ]);
    this.cache.invalidate('customers-all');
    // `void`: invalidar cache nao pode atrasar nem derrubar a mutacao que
    // acabou de ser gravada (o servico ja engole e loga os proprios erros).
    void this.sharedCache.invalidate('dashboard-stats');
    return toCustomerResponse(customer, resolveLateFeeConfig(toSettingsMap(settings)));
  }
}
