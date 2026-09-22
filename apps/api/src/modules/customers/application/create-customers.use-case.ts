import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { CreateCustomerDto } from '../presentation/create-customer.dto';
import { toCustomerResponse } from '../domain/customer.entity';
import { resolveLateFeeConfig } from '../domain/late-fee-config';
import { ResourceConflictException } from '../../../shared/exceptions/app.exceptions';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { SharedCacheService } from '../../../shared/cache/shared-cache.service';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';

@Injectable()
export class CreateCustomersUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly notificationsService: NotificationsService,
    private readonly cache: TtlCacheService,
    private readonly sharedCache: SharedCacheService,
    private readonly settingsRepository: SettingsRepository,
  ) {}

  async execute(dto: CreateCustomerDto, createdById: string) {
    let customer: any;
    try {
      customer = await this.customersRepository.create({
        name: dto.name,
        cpfCnpj: dto.cpfCnpj,
        email: dto.email,
        phone: dto.phone,
        ddi: dto.ddi,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        zipCode: dto.zipCode,
        country: dto.country,
        profession: dto.profession,
        tag: dto.tag,
        seller: dto.seller,
        notes: dto.notes,
        createdById,
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ResourceConflictException('Já existe um cliente com este CPF/CNPJ');
      }
      throw new InternalServerErrorException('Erro ao processar a solicitação');
    }
    this.cache.invalidate('customers-all');
    // `void`: invalidar cache nao pode atrasar nem derrubar a mutacao que
    // acabou de ser gravada (o servico ja engole e loga os proprios erros).
    void this.sharedCache.invalidate('dashboard-stats');
    const settings = await this.settingsRepository.findAll();
    const response = toCustomerResponse(customer, resolveLateFeeConfig(toSettingsMap(settings)));
    this.notificationsService.notifyManagers(
      'INFO',
      'Novo cliente cadastrado',
      `${response.name} foi adicionado à base de clientes.`,
      ['ADMIN', 'MANAGER'],
      '/customers',
    ).catch(() => {});
    return response;
  }
}
