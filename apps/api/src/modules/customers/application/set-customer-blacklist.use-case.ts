import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';
import { toCustomerResponse } from '../domain/customer.entity';
import { resolveLateFeeConfig } from '../domain/late-fee-config';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { toSettingsMap } from '../../settings/domain/settings.entity';
import { InvalidOperationException } from '../../../shared/exceptions/app.exceptions';

/**
 * Coloca e tira um cliente da blacklist. Restrito a MANAGER/ADMIN/DEV na
 * controller — blacklist tira um cliente da fila de receita, então é decisão de
 * liderança, e o operador não pode "limpar" a própria carteira.
 *
 * Devolve o cliente no mesmo formato do GET /customers/:id para a tela poder
 * atualizar o estado sem uma segunda requisição.
 */
@Injectable()
export class SetCustomerBlacklistUseCase {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly settingsRepository: SettingsRepository,
  ) {}

  async add(id: string, reason: string, userId: string) {
    const customer = await this.customersRepository.findById(id);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    // Já na blacklist: recusa em vez de sobrescrever silenciosamente, senão a
    // segunda marcação apagaria o motivo e o responsável originais.
    if (customer.blacklistedAt) {
      throw new InvalidOperationException('Cliente já está na blacklist');
    }
    return this.respond(
      await this.customersRepository.update(id, {
        blacklistedAt: new Date(),
        blacklistReason: reason.trim(),
        blacklistedById: userId,
      }),
    );
  }

  async remove(id: string) {
    const customer = await this.customersRepository.findById(id);
    if (!customer) throw new NotFoundException('Cliente não encontrado');
    if (!customer.blacklistedAt) {
      throw new InvalidOperationException('Cliente não está na blacklist');
    }
    // Limpa motivo e responsável junto: mantê-los sem a data deixaria a tela
    // exibindo o motivo de uma blacklist que não vale mais.
    return this.respond(
      await this.customersRepository.update(id, {
        blacklistedAt: null,
        blacklistReason: null,
        blacklistedById: null,
      }),
    );
  }

  private async respond(customer: any) {
    const settings = await this.settingsRepository.findAll();
    return toCustomerResponse(customer, resolveLateFeeConfig(toSettingsMap(settings)));
  }
}
