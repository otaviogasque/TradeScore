import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';

// Setor responsável por aprovar negociações fora da alçada do operador. Casado por
// ILIKE parcial contra User.department (ver NotificationsService.notifySectorLeads).
export const COLLECTIONS_SECTOR = 'Cobrança';

/**
 * Pedido de aprovação vai para o LÍDER do setor de Cobrança. Se não houver líder
 * cadastrado nesse setor, cai no fallback de avisar os gestores/admins para a
 * aprovação não ficar travada. Fire-and-forget: falha de notificação não derruba
 * a operação que pediu a aprovação.
 */
export function notifyApprovers(notificationsService: NotificationsService, title: string, body: string): void {
  notificationsService
    .notifySectorLeads('WARNING', title, body, COLLECTIONS_SECTOR, '/negotiations')
    .then((notified) => {
      if (notified === 0) {
        return notificationsService.notifyManagers('WARNING', title, body, ['ADMIN', 'MANAGER', 'DEV'], '/negotiations');
      }
    })
    .catch(() => {});
}

@Injectable()
export class NegotiationApprovalService {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Coloca a negociação de volta em PENDING por causa de um parcelamento longo
   * decidido depois do rascunho (ver needsInstallmentsApproval). Grava o novo
   * número de parcelas junto, para que a aprovação valha exatamente para ele.
   */
  async requestInstallmentsApproval(negotiationId: string, installments: number, customerName?: string | null) {
    const updated = await this.negotiationsRepository.update(negotiationId, {
      plannedInstallments: installments,
      discountApprovalStatus: 'PENDING',
      discountApprovedById: null,
      discountApprovedAt: null,
    });
    notifyApprovers(
      this.notificationsService,
      'Parcelamento longo aguardando aprovação',
      `${customerName ?? 'Cliente'}: parcelamento em ${installments}x aguardando aprovação.`,
    );
    return updated;
  }
}
