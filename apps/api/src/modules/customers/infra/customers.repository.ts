import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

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
          financialTitles: {
            where: { deletedAt: null },
            include: { installments: { where: { deletedAt: null } } },
          },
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
        financialTitles: {
          where: { deletedAt: null },
          include: { installments: { where: { deletedAt: null } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Sem paginação, de propósito: usada pelo dashboard para agregar contagens/
  // somas sobre a base inteira de clientes, não uma página. Só traz os campos
  // necessários para derivar CustomerSummary (ver deriveCustomerSummary).
  /**
   * Usa buildWhere, o MESMO filtro da listagem — antes aplicava apenas
   * `createdById`, e o resultado era um dashboard que contradizia a tela ao
   * lado: o operador via 9.695 inadimplentes na listagem e "0 total de
   * inadimplentes" no KPI logo acima (medido em 21/09/2026).
   *
   * A regra da listagem tem tres partes (proprios + em negociacao + carteira
   * livre) e e a definicao correta do que o operador enxerga; o dashboard tem
   * de contar sobre o mesmo conjunto, senao os dois numeros nunca fecham.
   */
  findAllForStats(createdById?: string) {
    const where = this.buildWhere(undefined, createdById);
    return this.prisma.customer.findMany({
      where,
      select: {
        id: true,
        financialTitles: {
          where: { deletedAt: null },
          select: {
            status: true,
            isWrittenOff: true,
            installments: {
              where: { deletedAt: null },
              select: { status: true, amount: true, dueDate: true },
            },
          },
        },
      },
    });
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
