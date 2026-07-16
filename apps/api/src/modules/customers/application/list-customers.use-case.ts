import { Injectable } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { toCustomerResponse } from '../domain/customer.entity';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';

const ALL_CACHE_TTL_MS = 30_000;

@Injectable()
export class ListCustomersUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(search?: string, createdById?: string, page = 1, limit = 25, all = false) {
    if (all) {
      // A tela de Gestão de Inadimplentes precisa da base inteira (busca/filtros
      // avançados/paginação são client-side) — cacheado porque essa consulta
      // agrega ~85 mil parcelas e leva alguns segundos (ver GetDashboardStatsUseCase).
      return this.cache.getOrSet(`customers-all:${search ?? ''}:${createdById ?? 'all'}`, ALL_CACHE_TTL_MS, async () => {
        const data = await this.customersRepository.findAllUnpaginated(search, createdById);
        const mapped = data.map(toCustomerResponse);
        return { data: mapped, total: mapped.length, page: 1, limit: mapped.length, totalPages: 1 };
      });
    }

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
