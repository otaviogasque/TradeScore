import { Injectable } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { toCustomerResponse } from '../domain/customer.entity';
import { resolveLateFeeConfig } from '../domain/late-fee-config';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const ALL_CACHE_TTL_MS = 30_000;

@Injectable()
export class ListCustomersUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly settingsRepository: SettingsRepository,
    private readonly cache: TtlCacheService,
  ) {}

  private async getLateFeeConfig() {
    const settings = await this.settingsRepository.findAll();
    return resolveLateFeeConfig(toSettingsMap(settings));
  }

  async execute(search?: string, createdById?: string, page = 1, limit = 25, all = false, light = false) {
    if (all && light) {
      // Sem financeiro nenhum — não precisa de lateFeeConfig nem de
      // deriveCustomerSummary, só a base crua já é a resposta.
      return this.cache.getOrSet(`customers-lite:${search ?? ''}:${createdById ?? 'all'}`, ALL_CACHE_TTL_MS, async () => {
        const data = await this.customersRepository.findAllLite(search, createdById);
        return { data, total: data.length, page: 1, limit: data.length, totalPages: 1 };
      });
    }

    if (all) {
      // A tela de Gestão de Inadimplentes precisa da base inteira (busca/filtros
      // avançados/paginação são client-side) — cacheado porque essa consulta
      // agrega ~85 mil parcelas e leva alguns segundos (ver GetDashboardStatsUseCase).
      return this.cache.getOrSet(`customers-all:${search ?? ''}:${createdById ?? 'all'}`, ALL_CACHE_TTL_MS, async () => {
        const [data, lateFeeConfig] = await Promise.all([
          this.customersRepository.findAllUnpaginated(search, createdById),
          this.getLateFeeConfig(),
        ]);
        const mapped = data.map((customer) => toCustomerResponse(customer, lateFeeConfig));
        return { data: mapped, total: mapped.length, page: 1, limit: mapped.length, totalPages: 1 };
      });
    }

    const [{ data, total }, lateFeeConfig] = await Promise.all([
      this.customersRepository.findAll(search, createdById, page, limit),
      this.getLateFeeConfig(),
    ]);
    return {
      data: data.map((customer) => toCustomerResponse(customer, lateFeeConfig)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
