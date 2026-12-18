import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { tabela } from '../../../infra/prisma/schema-qualificado';
import { NEGOTIATION_STATUS_TO_PRISMA } from '../domain/negotiations.entity';
import { completeCoveredInstallmentsTx, revertCoveredInstallmentsTx, recoverInstallmentsTx } from '../domain/negotiation-installments';
import { ResourceConflictException } from '../../../shared/exceptions/app.exceptions';

const round2 = (n: number) => Math.round(n * 100) / 100;
const OPEN_INSTALLMENT_STATUSES = ['PENDING', 'OVERDUE'];

@Injectable()
export class NegotiationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    customerId?: string,
    status?: string,
    createdById?: string,
    includeArchived = false,
    pendingDiscountApproval = false,
  ) {
    const where: any = { deletedAt: null };
    if (!includeArchived) where.archivedAt = null;
    if (customerId) where.customerId = customerId;
    if (status) where.status = NEGOTIATION_STATUS_TO_PRISMA[status] ?? status;
    if (createdById) where.createdById = createdById;
    if (pendingDiscountApproval) where.discountApprovalStatus = 'PENDING';
    return this.prisma.negotiation.findMany({
      where,
      include: {
        createdBy: { select: { id: true, name: true } },
        paymentPlan: { orderBy: { sequenceNumber: 'asc' } },
        // Cliente embutido — a tela de Negociações usa nome/email/telefone/CPF
        // pra exibir, buscar e exportar. Sem isso, o front baixava a base
        // INTEIRA de clientes só pra resolver esses campos por linha.
        customer: true,
        // Forma(s) de pagamento do título original coberto por essa negociação —
        // usado só para derivar `paymentMethods` na resposta (ver toNegotiationResponse),
        // permite filtrar a listagem por forma de pagamento sem outra chamada por linha.
        coveredInstallments: {
          select: { installment: { select: { financialTitle: { select: { paymentMethod: true } } } } },
        },
        campaign: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Usada pelo dashboard: cobre tanto a contagem de negociações ativas quanto
  // a soma de valores recuperados nos últimos meses (ver GetDashboardStatsUseCase)
  // com uma única query, sem paginar nem trazer negociações irrelevantes.
  findForStats(createdById?: string, recoveredSince?: Date) {
    const customerFilter = createdById ? { customer: { createdById } } : {};
    return this.prisma.negotiation.findMany({
      where: {
        deletedAt: null,
        ...customerFilter,
        OR: [
          { status: { in: ['IN_PROGRESS', 'AGREED'] } },
          { amountRecovered: { not: null }, updatedAt: { gte: recoveredSince } },
        ],
      },
      select: { status: true, amountRecovered: true, updatedAt: true },
    });
  }

  findActiveByCustomer(customerId: string) {
    const where: any = {
      customerId,
      deletedAt: null,
      status: { notIn: ['CANCELLED', 'COMPLETED'] },
    };
    return this.prisma.negotiation.findFirst({
      where,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  findById(id: string) {
    return this.prisma.negotiation.findFirst({
      where: { id, deletedAt: null },
      include: {
        createdBy: { select: { id: true, name: true } },
        customer: true,
        campaign: { select: { id: true, name: true } },
      },
    });
  }

  // Só para o fluxo de restaurar — precisa encontrar a negociação MESMO já
  // descartada (findById normal filtra deletedAt: null e nunca a encontraria).
  // Negociações do aluno que ainda esperam o termo assinado (webhook da Clicksign).
  // Pelo e-mail; sem ninguém pelo e-mail, pelo nome exato (há aluno sem e-mail).
  async findAwaitingTermIds(email: string | null, name: string | null): Promise<string[]> {
    const base = { deletedAt: null, termStatus: 'PENDING' as const, status: { not: 'CANCELLED' as const } };
    if (email) {
      const porEmail = await this.prisma.negotiation.findMany({
        where: { ...base, customer: { email: { equals: email, mode: 'insensitive' }, deletedAt: null } },
        select: { id: true },
      });
      if (porEmail.length) return porEmail.map((n) => n.id);
    }
    if (!name) return [];
    const porNome = await this.prisma.negotiation.findMany({
      where: { ...base, customer: { name: { equals: name, mode: 'insensitive' }, deletedAt: null } },
      select: { id: true },
    });
    return porNome.map((n) => n.id);
  }

  findByIdIncludingDeleted(id: string) {
    return this.prisma.negotiation.findFirst({
      where: { id },
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
    });
  }

  findAllDiscarded(customerId?: string) {
    const where: any = { deletedAt: { not: null } };
    if (customerId) where.customerId = customerId;
    return this.prisma.negotiation.findMany({
      where,
      // Mesmo motivo do findAll — a tela de descartadas usa a mesma tabela e
      // precisa do cliente embutido pra exibir/buscar sem baixar a base toda.
      include: { createdBy: { select: { id: true, name: true } }, customer: true },
      orderBy: { deletedAt: 'desc' },
    });
  }

  // Reverte as parcelas cobertas (RENEGOTIATED -> PENDING/OVERDUE) ao excluir —
  // sem isso a dívida ficava presa fora do "Total em Aberto" do cliente pra
  // sempre, sem nunca ter sido paga nem cancelada de fato.
  softDeleteAndRevertInstallments(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const negotiation = await tx.negotiation.update({ where: { id }, data: { deletedAt: new Date() } });
      await revertCoveredInstallmentsTx(tx, id);
      return negotiation;
    });
  }

  archive(id: string) {
    return this.prisma.negotiation.update({
      where: { id },
      data: { archivedAt: new Date() },
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  // Inverso de softDeleteAndRevertInstallments — recobre (RENEGOTIATED) as
  // parcelas que ainda estiverem em aberto (ver recoverInstallmentsTx).
  restoreAndRecoverInstallments(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const negotiation = await tx.negotiation.update({ where: { id }, data: { deletedAt: null } });
      await recoverInstallmentsTx(tx, id);
      return negotiation;
    });
  }

  create(data: any) {
    return this.prisma.negotiation.create({
      data,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  // Cria a negociação já vinculada às parcelas selecionadas (NegotiationInstallment),
  // marcando-as RENEGOTIATED e os títulos afetados como IN_NEGOTIATION — é assim
  // que elas saem do somatório de saldo aberto do cliente (deriveCustomerSummary só
  // soma PENDING/OVERDUE) no exato momento em que entram em negociação.
  createWithInstallments(
    data: any,
    installments: { id: string; amount: Prisma.Decimal | number; financialTitleId: string }[],
  ) {
    const originalAmount = installments.reduce((sum, i) => sum + Number(i.amount), 0);
    const installmentIds = installments.map((i) => i.id);
    return this.prisma.$transaction(async (tx) => {
      // Trava as linhas das parcelas (ORDER BY id evita deadlock entre
      // transações concorrentes que travam o mesmo conjunto em ordens
      // diferentes) e SÓ DEPOIS revalida o status — fecha a corrida em que duas
      // negociações concorrentes passavam pela checagem "ainda aberta" (feita
      // fora de qualquer transação/lock no use case) antes de qualquer uma
      // commitar, cobrindo a mesma parcela duas vezes.
      // `tabela(...)` e nao `installments` solto: SQL cru resolve pelo
      // search_path, e o pooler do Supabase deixa o search_path de uma conexao
      // vazar para a seguinte (ver schema-qualificado.ts). Contaminado, este
      // SELECT travaria linhas do schema errado, `locked` voltaria vazio, a
      // revalidacao abaixo nao acharia nada fora de OPEN e a guarda passaria em
      // silencio — deixando duas negociacoes cobrirem a mesma parcela.
      const locked = await tx.$queryRaw<{ id: string; status: string }[]>`
        SELECT id, status FROM ${tabela('installments')} WHERE id = ANY(${installmentIds}) ORDER BY id FOR UPDATE
      `;
      // Travou menos linhas do que pediu = não dá para afirmar nada sobre as
      // que faltaram, e a checagem abaixo passaria no vácuo: `locked` vazio
      // produz `notOpen` vazio, que parece "está tudo aberto".
      //
      // Medido em 22/09/2026 com um cliente apontado para outro schema: as duas
      // negociações concorrentes foram criadas sobre as MESMAS parcelas, sem
      // erro nenhum — a guarda existia e nunca disparou. Qualquer causa de
      // resultado curto (parcela apagada entre a leitura e a transação, id
      // inválido, schema errado) tem de falhar alto, não silenciosamente.
      if (locked.length !== installmentIds.length) {
        const encontrados = new Set(locked.map((i) => i.id));
        const faltando = installmentIds.filter((id) => !encontrados.has(id));
        throw new ResourceConflictException(
          `Não foi possível travar todas as parcelas da negociação ` +
            `(${locked.length} de ${installmentIds.length}). Parcelas não encontradas: ${faltando.join(', ')}`,
        );
      }

      const notOpen = locked.filter((i) => !OPEN_INSTALLMENT_STATUSES.includes(i.status));
      if (notOpen.length > 0) {
        throw new ResourceConflictException(
          `Parcelas já cobertas por outra negociação ou quitadas: ${notOpen.map((i) => i.id).join(', ')}`,
        );
      }

      const negotiation = await tx.negotiation.create({
        data: { ...data, originalAmount },
        include: {
          createdBy: { select: { id: true, name: true } },
          campaign: { select: { id: true, name: true } },
        },
      });

      await tx.negotiationInstallment.createMany({
        data: installments.map((i) => ({ negotiationId: negotiation.id, installmentId: i.id })),
      });

      // Observação informada ao registrar: entra como a primeira anotação, com
      // autor e data, onde as próximas anotações já aparecem. Na mesma
      // transação: negociação salva sem a observação não pode acontecer.
      const observacao = typeof data.notes === 'string' ? data.notes.trim() : '';
      if (observacao && data.createdById) {
        await tx.negotiationNote.create({
          data: { negotiationId: negotiation.id, userId: data.createdById, content: observacao },
        });
      }

      await tx.installment.updateMany({
        where: { id: { in: installmentIds } },
        data: { status: 'RENEGOTIATED' },
      });

      const financialTitleIds = [...new Set(installments.map((i) => i.financialTitleId))];
      await tx.financialTitle.updateMany({
        where: { id: { in: financialTitleIds }, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
        data: { status: 'IN_NEGOTIATION' },
      });

      return negotiation;
    });
  }

  update(id: string, data: any) {
    return this.prisma.negotiation.update({
      where: { id },
      data,
      include: { createdBy: { select: { id: true, name: true } } },
    });
  }

  // Usado pelo encerramento (cancelamento): além de atualizar a negociação,
  // devolve ao estado aberto as parcelas que ela cobria (ver revertCoveredInstallmentsTx).
  closeAndRevertInstallments(id: string, data: any) {
    return this.prisma.$transaction(async (tx) => {
      const negotiation = await tx.negotiation.update({
        where: { id },
        data,
        include: { createdBy: { select: { id: true, name: true } } },
      });
      await revertCoveredInstallmentsTx(tx, id);
      return negotiation;
    });
  }

  // Payment method(s) dos títulos cobertos pelas parcelas desta negociação —
  // usado pra decidir a taxa de comissão por forma de pagamento (ver
  // NegotiationCompletionSideEffectsService). Uma negociação pode cobrir
  // parcelas de mais de um FinancialTitle; o chamador decide o que fazer
  // quando o array tem mais de 1 valor distinto (regra ambígua).
  async findPaymentMethods(negotiationId: string): Promise<string[]> {
    const links = await this.prisma.negotiationInstallment.findMany({
      where: { negotiationId },
      select: { installment: { select: { financialTitle: { select: { paymentMethod: true } } } } },
    });
    const methods = links
      .map((link) => link.installment.financialTitle.paymentMethod)
      .filter((method): method is string => !!method);
    return [...new Set(methods)];
  }

  // Quais das parcelas informadas já estão cobertas por outra negociação ainda
  // ativa (qualquer status exceto CANCELLED) — usado para impedir negociar
  // duas vezes a mesma parcela.
  async findActiveNegotiationInstallmentIds(installmentIds: string[]): Promise<string[]> {
    if (installmentIds.length === 0) return [];
    const links = await this.prisma.negotiationInstallment.findMany({
      where: {
        installmentId: { in: installmentIds },
        negotiation: { status: { not: 'CANCELLED' }, deletedAt: null },
      },
      select: { installmentId: true },
    });
    return links.map((link) => link.installmentId);
  }

  // Registra que `amount` foi recuperado por essa negociação (pagamento confirmado
  // via gateway ou aprovação manual). Não abre transação própria — o chamador decide
  // se isso faz parte de uma transação maior (ex.: junto da confirmação da Charge)
  // ou de uma dedicada (ex.: aprovação manual, ver registerRecoveryAndComplete).
  //
  // amortizedAmount: quanto sai do saldo devedor, quando difere do que entrou. Só
  // o adiantamento de parcelas usa (o cliente paga 95% e o saldo cai 100% do
  // valor de face — ver billing/domain/negotiation-advance.ts).
  async registerRecoveryTx(
    tx: Prisma.TransactionClient,
    negotiationId: string,
    amount: number,
    amortizedAmount: number = amount,
  ): Promise<{ negotiation: any; justCompleted: boolean; justAgreed: boolean }> {
    const negotiation = await tx.negotiation.findUniqueOrThrow({ where: { id: negotiationId } });
    const baseRemaining =
      negotiation.remainingBalance != null
        ? Number(negotiation.remainingBalance)
        : Number(negotiation.proposedAmount);
    const amountRecovered = round2(Number(negotiation.amountRecovered ?? 0) + amount);
    const remainingBalance = Math.max(0, round2(baseRemaining - amortizedAmount));
    const justCompleted = remainingBalance <= 0 && negotiation.status !== 'COMPLETED';
    // Primeiro pagamento sem quitar (entrada ou 1ª parcela): o acordo está fechado
    // e em curso — "Acordado", não "Pendente" (17/12/2026). Antes, só a aprovação
    // manual fazia isso; pago pelo gateway, ficava PENDING até a última parcela.
    const justAgreed = !justCompleted && amount > 0 && ['PENDING', 'IN_PROGRESS'].includes(negotiation.status);

    const updated = await tx.negotiation.update({
      where: { id: negotiationId },
      data: {
        amountRecovered,
        remainingBalance,
        ...(justCompleted ? { status: 'COMPLETED' } : justAgreed ? { status: 'AGREED' } : {}),
      },
      include: { customer: { select: { name: true } } },
    });

    return { negotiation: updated, justCompleted, justAgreed };
  }

  // Inverso de registerRecoveryTx — usado quando um pagamento CONFIRMED é
  // estornado pelo gateway (ver ChargesRepository.applyStatusFromGatewayTx,
  // status=REFUNDED). Reabre a negociação (volta pra IN_PROGRESS) se ela tinha
  // sido completada por esse pagamento e reverter o valor faz o saldo devedor
  // voltar a ser positivo — sem isso, o estorno ficava só no Payment/Charge e a
  // negociação continuava "concluída"/contando o valor como recuperado pra sempre.
  //
  // O saldo volta pelo que tinha sido amortizado (amortizedAmount), não pelo
  // recuperado: com adiantamento os dois diferem, e "proposto - recuperado"
  // devolveria ao saldo o desconto que o cliente ganhou.
  async reverseRecoveryTx(
    tx: Prisma.TransactionClient,
    negotiationId: string,
    amount: number,
    amortizedAmount: number = amount,
  ): Promise<{ negotiation: any }> {
    const negotiation = await tx.negotiation.findUniqueOrThrow({ where: { id: negotiationId } });
    const proposed = Number(negotiation.proposedAmount);
    const amountRecovered = Math.max(0, round2(Number(negotiation.amountRecovered ?? 0) - amount));
    const baseRemaining =
      negotiation.remainingBalance != null
        ? Number(negotiation.remainingBalance)
        : Math.max(0, proposed - Number(negotiation.amountRecovered ?? 0));
    const remainingBalance = Math.min(proposed, round2(baseRemaining + amortizedAmount));
    const reopens = negotiation.status === 'COMPLETED' && remainingBalance > 0;

    const updated = await tx.negotiation.update({
      where: { id: negotiationId },
      data: {
        amountRecovered,
        remainingBalance,
        ...(reopens ? { status: 'IN_PROGRESS' } : {}),
      },
      include: { customer: { select: { name: true } } },
    });

    return { negotiation: updated };
  }

  // Usado pela aprovação manual — abre sua própria transação (diferente do fluxo de
  // billing, que já roda dentro da transação de confirmação da Charge/Payment).
  registerRecoveryAndComplete(negotiationId: string, amount: number) {
    return this.prisma.$transaction(async (tx) => {
      const result = await this.registerRecoveryTx(tx, negotiationId, amount);
      if (result.justCompleted) {
        await completeCoveredInstallmentsTx(tx, negotiationId);
      }
      return result;
    });
  }

  // Planos de cobrança da negociação, no formato que manualApprovalMode lê.
  findChargePlansForApproval(negotiationId: string) {
    return this.prisma.negotiationChargePlan.findMany({
      where: { negotiationId },
      select: { isDownPayment: true, status: true, installments: true, totalValue: true, totalValueBrl: true },
    });
  }

  // Aprovação manual da ENTRADA de uma renegociação parcelada (ver
  // manualApprovalMode): soma a entrada ao recebido e passa o acordo para
  // AGREED. As parcelas originais só viram pagas se esse valor zerar o saldo —
  // o mesmo critério de qualquer pagamento (registerRecoveryTx).
  registerDownPaymentManually(negotiationId: string, amount: number) {
    return this.prisma.$transaction(async (tx) => {
      // registerRecoveryTx já passa para AGREED quando o valor não quita.
      const result = await this.registerRecoveryTx(tx, negotiationId, amount);
      if (result.justCompleted) {
        await completeCoveredInstallmentsTx(tx, negotiationId);
      }
      return result;
    });
  }

  findNotesByNegotiationId(negotiationId: string) {
    return this.prisma.negotiationNote.findMany({
      where: { negotiationId },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  createNote(negotiationId: string, userId: string, content: string) {
    return this.prisma.negotiationNote.create({
      data: { negotiationId, userId, content },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  findNoteById(noteId: string) {
    return this.prisma.negotiationNote.findUnique({ where: { id: noteId } });
  }

  deleteNote(noteId: string) {
    return this.prisma.negotiationNote.delete({ where: { id: noteId } });
  }
}
