import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { LateFeeConfig } from '../domain/late-fee-config';
import { CustomerStatsRow, montarConsultaStats } from './customer-stats.sql';

/**
 * Só o que deriveCustomerSummary lê, para as LISTAGENS. A resposta da lista
 * nunca devolve títulos nem parcelas (toCustomerResponse os troca pelo resumo),
 * então trazer todas as colunas de todas as parcelas era peso morto: medido em
 * 13/11/2026 sobre 10.955 alunos, 54 MB e ~4,8 s com tudo, contra 16 MB e
 * ~3,1 s com isto.
 *
 * Parcela paga, renegociada ou cancelada não muda nenhum campo do resumo
 * (valor em aberto, vencida mais antiga, status): fica de fora. O detalhe do
 * aluno (findById) continua trazendo tudo.
 */
const LIST_SUMMARY_TITLES = {
  where: { deletedAt: null },
  select: {
    status: true,
    isWrittenOff: true,
    description: true,
    costCenter: true,
    unit: true,
    paymentMethod: true,
    installments: {
      where: { deletedAt: null, status: { in: ['PENDING', 'OVERDUE'] } },
      select: { status: true, amount: true, dueDate: true },
    },
  },
} satisfies Prisma.Customer$financialTitlesArgs;

/**
 * Coluna "Renegociação" da tabela de inadimplentes: o aluno tem renegociação no
 * TradeScore que não foi cancelada nem descartada (concluída conta — ele
 * renegociou). Contagem no banco, uma por aluno; vira `hasRenegotiation` em
 * toCustomerResponse.
 */
const RENEGOTIATION_COUNT = {
  select: { negotiations: { where: { deletedAt: null, status: { not: 'CANCELLED' } } } },
} satisfies Prisma.CustomerCountOutputTypeDefaultArgs;

@Injectable()
export class CustomersRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(search?: string, createdById?: string) {
    const AND: any[] = [{ deletedAt: null }];
    if (search) {
      AND.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { cpfCnpj: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (createdById) {
      AND.push({
        OR: [
          // Clientes que o próprio operador cadastrou.
          { createdById },
          // Clientes com quem o operador já negocia (mesmo que outro tenha cadastrado).
          { negotiations: { some: { createdById, deletedAt: null } } },
          // Disponíveis: ninguém tem negociação aberta com esse cliente ainda — todo
          // operador precisa enxergar a carteira "livre" pra poder puxar um cliente
          // novo pra negociar. Some resto (financeiros importados via BigQuery, sem
          // createdById e sem negociação de ninguém) some da lista se essa condição
          // não existir. "Aberta" = mesmo critério de trava/lock — ver
          // NegotiationsRepository.findActiveByCustomer.
          { negotiations: { none: { deletedAt: null, status: { notIn: ['CANCELLED', 'COMPLETED'] } } } },
        ],
      });
    }
    return { AND };
  }

  async findAll(search?: string, createdById?: string, page = 1, limit = 25) {
    const where = this.buildWhere(search, createdById);
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        include: {
          createdBy: { select: { id: true, name: true } },
          financialTitles: LIST_SUMMARY_TITLES,
          _count: RENEGOTIATION_COUNT,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { data, total };
  }

  // Versão "leve" da base completa — pra telas que só precisam de nome/e-mail
  // pra exibir/buscar (ex.: seletor de cliente numa negociação, nome numa
  // lista de pagamentos), não do financeiro inteiro de cada cliente. Sem
  // include de financialTitles/installments: é isso que evita o egress alto
  // (cada linha aqui pesa uma fração do que pesa em findAllUnpaginated).
  findAllLite(search?: string, createdById?: string) {
    return this.prisma.customer.findMany({
      where: this.buildWhere(search, createdById),
      // blacklistedAt entra mesmo na versão leve (uma coluna booleana, custo
      // desprezível): quem consome esta lista exibe cliente em tela, e sinalizar
      // a marca é sempre mais útil que descobri-la ao levar 422 numa cobrança.
      select: { id: true, name: true, email: true, phone: true, cpfCnpj: true, blacklistedAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Sem paginação, de propósito: usada pela tela de Gestão de Inadimplentes,
  // que faz busca/filtros avançados/paginação inteiramente client-side sobre
  // a base completa (os filtros dependem de status/openAmount derivados, que
  // não são colunas — ver deriveCustomerSummary). Mesmo formato de retorno de
  // findAll, só sem skip/take.
  findAllUnpaginated(search?: string, createdById?: string) {
    return this.prisma.customer.findMany({
      where: this.buildWhere(search, createdById),
      include: {
        createdBy: { select: { id: true, name: true } },
        financialTitles: LIST_SUMMARY_TITLES,
        _count: RENEGOTIATION_COUNT,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Resumo financeiro por cliente para o dashboard, agregado no BANCO: uma
   * linha por cliente em vez de todas as parcelas. Substituiu o findAllForStats,
   * que trazia 90 mil parcelas para somar em memória — ver customer-stats.sql.ts
   * para as medições e para o comparador que garante que as duas contas batem.
   *
   * O escopo do operador repete as MESMAS três partes do buildWhere (próprios +
   * em negociação + carteira livre). Não é detalhe: quando o dashboard contava
   * por outra regra, o operador via 9.695 inadimplentes na listagem e "0" no KPI
   * logo acima (medido em 21/09/2026). Os dois têm de contar sobre o mesmo
   * conjunto, senão nunca fecham.
   */
  findStatsAggregated(
    config: LateFeeConfig,
    today: Date,
    createdById?: string,
  ): Promise<CustomerStatsRow[]> {
    return this.prisma.$queryRaw<CustomerStatsRow[]>(
      montarConsultaStats(config, today, createdById),
    );
  }

  findById(id: string) {
    return this.prisma.customer.findFirst({
      where: { id, deletedAt: null },
      include: {
        blacklistedBy: { select: { id: true, name: true } },
        financialTitles: {
          where: { deletedAt: null },
          include: { installments: { where: { deletedAt: null } } },
        },
      },
    });
  }

  // Mesma regra de visibilidade do buildWhere usado em findAll — um OPERATOR só
  // enxerga o cliente se: cadastrou, já negocia com ele, ou o cliente está livre
  // (sem negociação ativa de ninguém). Evita que um OPERATOR acesse via UUID
  // direto o detalhe de um cliente que só outro operador está negociando.
  findByIdScoped(id: string, createdById?: string) {
    if (!createdById) return this.findById(id);
    const { AND } = this.buildWhere(undefined, createdById);
    return this.prisma.customer.findFirst({
      where: { AND: [{ id }, ...AND] },
      include: {
        blacklistedBy: { select: { id: true, name: true } },
        financialTitles: {
          where: { deletedAt: null },
          include: { installments: { where: { deletedAt: null } } },
        },
      },
    });
  }

  /**
   * Escopo de ESCRITA do operador — deliberadamente mais estreito que o de
   * leitura acima.
   *
   * `findByIdScoped` inclui a carteira livre (cliente sem negociação aberta de
   * ninguém), e tem que incluir mesmo: é assim que o operador acha alguém novo
   * para negociar. Mas a carteira livre são os ~89 mil inadimplentes importados
   * do BigQuery. Reaproveitar aquele escopo para o PUT deixaria qualquer
   * operador editar o cadastro — CPF inclusive — de quase toda a base, e CPF é
   * a chave que amarra o título financeiro.
   *
   * Aqui só passa o que é dele de fato: cadastrou, ou está negociando.
   */
  findByIdOwnedBy(id: string, operatorId: string) {
    return this.prisma.customer.findFirst({
      where: {
        AND: [
          { id },
          { deletedAt: null },
          {
            OR: [
              { createdById: operatorId },
              { negotiations: { some: { createdById: operatorId, deletedAt: null } } },
            ],
          },
        ],
      },
    });
  }

  /**
   * Data da cobrança mais recente emitida para o cliente — qualquer forma de
   * pagamento, qualquer status, inclusive cancelada: a pergunta que o campo
   * responde no perfil é "quando foi a última vez que cobramos esta pessoa?", e
   * uma cobrança cancelada também foi uma cobrança emitida.
   *
   * Consulta separada, e não um include em findById: trazer payments->charges
   * junto do financeiro inteiro do cliente multiplicaria o peso da resposta para
   * derivar uma data. Vive aqui, no repositório de clientes, porque é projeção de
   * leitura do cliente — mesmo papel de deriveCustomerSummary.
   */
  async findLastChargeAt(customerId: string): Promise<Date | null> {
    const charge = await this.prisma.charge.findFirst({
      where: { payment: { customerId } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return charge?.createdAt ?? null;
  }

  create(data: any) {
    return this.prisma.customer.create({ data });
  }

  /**
   * Dedupe usada pelo adapter de sincronização: email tem prioridade sobre
   * telefone; nome nunca é usado como chave (alta taxa de falso positivo).
   */
  async findByIdentity(identity: { email?: string; phone?: string }) {
    if (identity.email) {
      const byEmail = await this.prisma.customer.findFirst({
        where: { email: { equals: identity.email, mode: 'insensitive' }, deletedAt: null },
      });
      if (byEmail) return byEmail;
    }
    if (identity.phone) {
      const byPhone = await this.prisma.customer.findFirst({
        where: { phone: identity.phone, deletedAt: null },
      });
      if (byPhone) return byPhone;
    }
    return null;
  }

  /**
   * Nome e contato de todos os alunos, para a sync ligar as parcelas de
   * `parcelas_recebimento` (que não têm e-mail nem telefone) ao aluno certo pelo
   * nome — ver attachByStudentName. ~11 mil linhas, só 4 colunas.
   */
  findAllIdentities() {
    return this.prisma.customer.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, email: true, phone: true, tag: true, country: true },
    });
  }

  findBasicById(id: string) {
    return this.prisma.customer.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true, email: true, phone: true, country: true },
    });
  }

  update(id: string, data: any) {
    return this.prisma.customer.update({
      where: { id },
      data,
      include: {
        blacklistedBy: { select: { id: true, name: true } },
        financialTitles: {
          where: { deletedAt: null },
          include: { installments: { where: { deletedAt: null } } },
        },
      },
    });
  }

  softDelete(id: string) {
    return this.prisma.customer.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  createNote(data: { customerId: string; userId: string; content: string }) {
    return this.prisma.customerNote.create({
      data,
      include: { user: { select: { id: true, name: true, role: true } } },
    });
  }

  findNotesByCustomer(customerId: string) {
    return this.prisma.customerNote.findMany({
      where: { customerId },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  findNoteById(noteId: string) {
    return this.prisma.customerNote.findUnique({ where: { id: noteId } });
  }

  deleteNote(noteId: string) {
    return this.prisma.customerNote.delete({ where: { id: noteId } });
  }
}
