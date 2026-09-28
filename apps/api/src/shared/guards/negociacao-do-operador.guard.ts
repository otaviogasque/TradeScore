import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';

/**
 * Operador só emite cobrança em negociação que ele mesmo criou.
 *
 * Regra de 14/08/2026: "quem cria a negociação também emite a cobrança dela" —
 * por isso OPERATOR tem `generate_links`. Mas a permissão diz O QUE a pessoa
 * pode fazer, não SOBRE O QUÊ. Medido em 28/09/2026: nenhuma das rotas de
 * emissão conferia a posse da negociação, então um operador com o id de uma
 * negociação alheia emitia cobrança nela. É um caminho de dinheiro, e o id de
 * negociação circula em tela, URL e log.
 *
 * Uma guarda em vez de checagem em cada caso de uso porque são oito rotas, em
 * três módulos, e a negociação chega por três caminhos diferentes. Espalhar a
 * regra é como ela acaba faltando em uma — que foi exatamente o que aconteceu
 * com a permissão em si.
 *
 * ADMIN, DEV e MANAGER passam direto: enxergam todas as negociações. 404 e não
 * 403 para o operador, como no resto do escopo de carteira: para ele, a
 * negociação alheia não existe.
 */
@Injectable()
export class NegociacaoDoOperadorGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user as { id: string; role: string } | undefined;
    if (!user || user.role !== 'OPERATOR') return true;

    const negotiationId = await this.resolverNegociacao(req);
    if (!negotiationId) throw new NotFoundException('Negociação não encontrada');

    const negociacao = await this.prisma.negotiation.findFirst({
      where: { id: negotiationId, deletedAt: null },
      select: { createdById: true },
    });
    if (!negociacao || negociacao.createdById !== user.id) {
      throw new NotFoundException('Negociação não encontrada');
    }
    return true;
  }

  /**
   * Os três caminhos pelos quais a negociação chega às rotas de emissão. A
   * guarda roda ANTES da validação do DTO, então o corpo ainda é o JSON cru —
   * daí a checagem de tipo.
   */
  private async resolverNegociacao(req: any): Promise<string | null> {
    const daUrl = req.params?.negotiationId;
    if (typeof daUrl === 'string' && daUrl) return daUrl;

    const doCorpo = req.body?.negotiationId;
    if (typeof doCorpo === 'string' && doCorpo) return doCorpo;

    // Link de checkout: só vem o id da cobrança. Cobrança → pagamento → negociação.
    const chargeId = req.params?.chargeId;
    if (typeof chargeId === 'string' && chargeId) {
      const cobranca = await this.prisma.charge.findUnique({
        where: { id: chargeId },
        select: { payment: { select: { negotiationId: true } } },
      });
      return cobranca?.payment?.negotiationId ?? null;
    }

    return null;
  }
}
