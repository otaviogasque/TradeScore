import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { normalizePaymentMethodKey } from '../domain/commission-rules';
import { COMMISSION_CONFIG_KEY, CommissionConfig, parseCommissionConfig } from '../domain/commission-policy';

@Injectable()
export class CommissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Sem filtro por usuário de propósito: com a dupla, a parceira ganha sobre
  // negociações que não são dela — o filtro é aplicado depois do split (ver
  // GetCommissionsUseCase).
  findAllNegotiationsSettled(startDate?: string, endDate?: string) {
    const where: any = {
      status: { in: ['AGREED', 'COMPLETED'] },
      deletedAt: null,
    };
    if (startDate) where.updatedAt = { ...where.updatedAt, gte: new Date(startDate) };
    if (endDate) where.updatedAt = { ...where.updatedAt, lte: new Date(endDate) };
    return this.prisma.negotiation.findMany({
      where,
      select: {
        id: true,
        createdById: true,
        createdAt: true,
        amountRecovered: true,
        createdBy: { select: { id: true, name: true } },
        // Vencimentos renegociados: definem a faixa de atraso das negociações
        // ainda sem comissão gravada.
        coveredInstallments: { select: { installment: { select: { dueDate: true } } } },
      },
    });
  }

  async findCoveredDueDates(negotiationId: string): Promise<Date[]> {
    const links = await this.prisma.negotiationInstallment.findMany({
      where: { negotiationId },
      select: { installment: { select: { dueDate: true } } },
    });
    return links.map((link) => link.installment.dueDate);
  }

  async getConfig(): Promise<CommissionConfig> {
    const row = await this.prisma.setting.findUnique({ where: { key: COMMISSION_CONFIG_KEY } });
    return parseCommissionConfig(row?.value);
  }

  saveConfig(config: CommissionConfig) {
    const value = JSON.stringify(config);
    return this.prisma.setting.upsert({
      where: { key: COMMISSION_CONFIG_KEY },
      update: { value },
      create: { key: COMMISSION_CONFIG_KEY, value },
    });
  }

  findActiveUser(id: string) {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: { id: true, name: true } });
  }

  findUserNames(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  }

  // Comissões já registradas (snapshot no fechamento) das negociações informadas.
  findCommissionsByNegotiationIds(negotiationIds: string[]) {
    if (negotiationIds.length === 0) return Promise.resolve([]);
    return this.prisma.commission.findMany({ where: { negotiationId: { in: negotiationIds } } });
  }

  findByNegotiationId(negotiationId: string) {
    return this.prisma.commission.findUnique({ where: { negotiationId } });
  }

  findAllRules() {
    return this.prisma.commissionRule.findMany({ orderBy: { paymentMethod: 'asc' } });
  }

  /**
   * Formas de pagamento que EXISTEM nos títulos financeiros, deduplicadas por chave
   * normalizada.
   *
   * A origem da lista é `FinancialTitle.paymentMethod`, e NÃO a tabela `PaymentMethod`
   * — são conceitos diferentes: o catálogo `PaymentMethod` é o que se oferece num link
   * de pagamento, enquanto o do título é o que a origem financeira registrou. A regra
   * de comissão casa contra o segundo, então é dele que a lista tem de vir; oferecer o
   * catálogo produziria regras que nunca casam.
   *
   * De cada grupo de grafias, devolve a MAIS FREQUENTE como rótulo — é a que o
   * operador reconhece. Como a busca da regra é normalizada, qualquer uma serviria;
   * a escolha é só de apresentação.
   */
  async findPaymentMethodsInUse(): Promise<string[]> {
    const grouped = await this.prisma.financialTitle.groupBy({
      by: ['paymentMethod'],
      _count: { _all: true },
    });

    const byKey = new Map<string, { label: string; count: number }>();
    for (const row of grouped) {
      const key = normalizePaymentMethodKey(row.paymentMethod);
      if (!key) continue;
      const count = row._count._all;
      const current = byKey.get(key);
      if (!current || count > current.count) {
        byKey.set(key, { label: (row.paymentMethod as string).trim(), count });
      }
    }

    return [...byKey.values()]
      .map((entry) => entry.label)
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  /**
   * Busca por chave NORMALIZADA, não por igualdade exata.
   *
   * Era `findUnique({ where: { paymentMethod } })`, o que exigia a grafia idêntica —
   * e a origem financeira grava a mesma forma de pagamento de até 8 jeitos (ver
   * normalizePaymentMethodKey). Resultado: a regra existia, não casava, e a comissão
   * caía silenciosamente no percentual padrão.
   *
   * Carrega a tabela inteira de propósito: são no máximo algumas dezenas de regras
   * (uma por forma de pagamento), então comparar em memória é mais simples e mais
   * correto que depender da extensão `unaccent` do Postgres — que exigiria migração.
   */
  async findRuleByPaymentMethod(paymentMethod: string) {
    const target = normalizePaymentMethodKey(paymentMethod);
    if (!target) return null;
    const rules = await this.prisma.commissionRule.findMany();
    return rules.find((rule) => normalizePaymentMethodKey(rule.paymentMethod) === target) ?? null;
  }

  /**
   * Atualiza a regra equivalente se ela já existir sob outra grafia, em vez de criar
   * uma segunda. Sem isso, cadastrar "PIX" com "pix" já cadastrado passaria pela
   * constraint `@unique` (são strings diferentes) e criaria duas regras que casam
   * com o mesmo pagamento — com a vencedora decidida pela ordem do banco.
   */
  async upsertRule(paymentMethod: string, percentage: number) {
    const existing = await this.findRuleByPaymentMethod(paymentMethod);
    if (existing) {
      return this.prisma.commissionRule.update({
        where: { id: existing.id },
        data: { percentage },
      });
    }
    return this.prisma.commissionRule.create({ data: { paymentMethod, percentage } });
  }

  async deleteRule(paymentMethod: string) {
    const existing = await this.findRuleByPaymentMethod(paymentMethod);
    if (!existing) return null;
    return this.prisma.commissionRule.delete({ where: { id: existing.id } });
  }

  // daysOverdue/partnerId/negotiatorShare: fotografia da regra no acordo (ver
  // commission-policy.ts). Ausentes no update (estorno), a fotografia fica.
  createCommission(data: {
    negotiationId: string;
    userId: string;
    paymentMethod: string;
    amount: number;
    rate: number;
    daysOverdue?: number;
    partnerId?: string | null;
    negotiatorShare?: number;
  }) {
    const { negotiationId, userId, ...rest } = data;
    return this.prisma.commission.upsert({
      where: { negotiationId },
      update: rest,
      create: data,
    });
  }
}
