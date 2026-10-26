import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { AuditRepository } from '../../audit/infra/audit.repository';
import { BankDetails, bankChanges, describeBankChanges, isCollectionsLead } from '../domain/bank-details';

/**
 * Regra dos dados bancários (ver bank-details.ts) num lugar só, para o PUT/POST
 * da tela e a rota própria de dados bancários aplicarem a mesma coisa.
 */
@Injectable()
export class BankDetailsGuardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditRepository: AuditRepository,
  ) {}

  /** Recusa (403) quando há mudança bancária e quem pede não é líder da Cobrança. */
  async assertCanChange(actorId: string | undefined, before: BankDetails | null, after: BankDetails) {
    const changes = bankChanges(before, after);
    if (changes.length === 0) return changes;
    const actor = actorId
      ? await this.prisma.user.findUnique({ where: { id: actorId }, select: { isSectorLead: true, department: true, status: true } })
      : null;
    if (!isCollectionsLead(actor)) {
      throw new ForbiddenException('Só o líder da Cobrança pode alterar os dados bancários da forma de pagamento.');
    }
    return changes;
  }

  /** Registra nos Logs o que mudou (valor anterior → novo). Nunca derruba a operação. */
  async logChanges(
    actorId: string,
    paymentMethod: { id: string; name: string },
    changes: ReturnType<typeof bankChanges>,
  ) {
    if (changes.length === 0) return;
    await this.auditRepository
      .create({
        userId: actorId,
        action: 'Atualização',
        module: 'pagamentos',
        entityId: paymentMethod.id,
        entityType: 'payment-methods',
        details: describeBankChanges(paymentMethod.name, changes),
      })
      .catch(() => {});
  }
}
