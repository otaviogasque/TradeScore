import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { RhUserLookupService } from '../../auth/infra/rh-user-lookup.service';
import { resolveAcessoRh, resolveDepartmentRh } from '../../auth/domain/resolve-role-rh';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { JWT_USER_CACHE_PREFIX } from '../../auth/infra/jwt.strategy';

export interface SyncRhUsersResult {
  criados: number;
  atualizados: number;
  desativados: number;
  semAcesso: number;
  detalhes: { email: string; acao: 'criado' | 'atualizado' | 'desativado'; papel: string; setor: string | null }[];
}

/**
 * Alinha a tabela local de usuários com o RH, sem depender de ninguém logar.
 *
 * O `findOrCreateBySaml` só age quando a pessoa entra: quem ganha acesso no RH
 * fica invisível no TradeScore até o primeiro login. Medido em 22/09/2026: a
 * tela de usuários mostrava 15 de 20, faltando o CFO, o Gerente Financeiro e os
 * três do time de BI — nenhum deles tinha entrado ainda.
 *
 * Mesmo papel que o SyncSpotUsersUseCase cumpria para o TradeSpot, com a regra
 * nova: `resolveAcessoRh` decide papel e acesso, e é a MESMA função que o login
 * usa. Não há segunda implementação da regra.
 *
 * `desativarSemAcesso` fica desligado por padrão porque as duas metades têm
 * peso muito diferente: criar e corrigir é aditivo, enquanto desativar tira 69
 * pessoas do sistema de uma vez. Quem chama decide.
 */
@Injectable()
export class SyncRhUsersUseCase {
  private readonly logger = new Logger(SyncRhUsersUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rh: RhUserLookupService,
    private readonly cache: TtlCacheService,
  ) {}

  async execute(opcoes: { desativarSemAcesso?: boolean } = {}): Promise<SyncRhUsersResult> {
    const colaboradores = await this.rh.listarColaboradores();
    if (!colaboradores) {
      throw new Error('Não foi possível ler o RH (credenciais ausentes ou consulta falhou)');
    }

    const locais = await this.prisma.user.findMany({
      where: { deletedAt: null },
      select: { id: true, email: true, name: true, role: true, status: true, department: true, isSectorLead: true },
    });
    const porEmail = new Map(locais.map((u) => [(u.email ?? '').trim().toLowerCase(), u]));

    const resultado: SyncRhUsersResult = {
      criados: 0, atualizados: 0, desativados: 0, semAcesso: 0, detalhes: [],
    };
    const vistosNoRh = new Set<string>();

    for (const colaborador of colaboradores) {
      vistosNoRh.add(colaborador.email);

      const acesso = resolveAcessoRh(colaborador);
      const setor = resolveDepartmentRh(colaborador);
      const nome = colaborador.nome?.trim() || colaborador.email;
      const existente = porEmail.get(colaborador.email);

      if (!acesso.temAcesso) {
        resultado.semAcesso++;
        // Não cria conta para quem não tem acesso: a tabela local existe para
        // quem usa o sistema, não para espelhar o RH inteiro.
        if (!existente) continue;

        // Tirar a marca de líder não é desativar: só para de rotear pedido de
        // aprovação para quem não entra mais no sistema. Por isso acontece mesmo
        // sem `desativarSemAcesso`. Em 01/10/2026 havia quatro gestores de
        // outros setores, já sem acesso, ainda marcados como líderes.
        if (existente.isSectorLead) {
          await this.prisma.user.update({ where: { id: existente.id }, data: { isSectorLead: false } });
          resultado.atualizados++;
          resultado.detalhes.push({ email: colaborador.email, acao: 'atualizado', papel: existente.role, setor: existente.department });
        }

        if (!opcoes.desativarSemAcesso || existente.status === 'INACTIVE') continue;

        await this.prisma.user.update({ where: { id: existente.id }, data: { status: 'INACTIVE' } });
        resultado.desativados++;
        resultado.detalhes.push({ email: colaborador.email, acao: 'desativado', papel: existente.role, setor: existente.department });
        continue;
      }

      const dados = {
        name: nome,
        role: acesso.role,
        status: acesso.status,
        department: setor,
        isSectorLead: acesso.isSectorLead,
      };

      if (!existente) {
        // `passwordHash` vazio é o mesmo que o findOrCreateBySaml grava: a
        // entrada é por SSO, então não há senha que sirva para nada aqui.
        await this.prisma.user.create({ data: { email: colaborador.email, passwordHash: '', ...dados } });
        resultado.criados++;
        resultado.detalhes.push({ email: colaborador.email, acao: 'criado', papel: acesso.role, setor });
        continue;
      }

      const mudou =
        existente.name !== dados.name ||
        existente.role !== dados.role ||
        existente.status !== dados.status ||
        existente.department !== dados.department ||
        existente.isSectorLead !== dados.isSectorLead;

      if (mudou) {
        await this.prisma.user.update({ where: { id: existente.id }, data: dados });
        resultado.atualizados++;
        resultado.detalhes.push({ email: colaborador.email, acao: 'atualizado', papel: acesso.role, setor });
      }
    }

    // Quem existe aqui e sumiu do RH: a fonte de verdade não o conhece mais.
    // Mesma decisão do ramo 'not_found' do findOrCreateBySaml.
    if (opcoes.desativarSemAcesso) {
      for (const u of locais) {
        const email = (u.email ?? '').trim().toLowerCase();
        if (vistosNoRh.has(email) || u.status === 'INACTIVE') continue;
        await this.prisma.user.update({ where: { id: u.id }, data: { status: 'INACTIVE' } });
        resultado.desativados++;
        resultado.detalhes.push({ email, acao: 'desativado', papel: u.role, setor: u.department });
      }
    }

    // Papel/status de qualquer usuário pode ter mudado — mais simples e seguro
    // invalidar o prefixo inteiro do que rastrear quais ids de fato mudaram.
    this.cache.invalidate(JWT_USER_CACHE_PREFIX);

    this.logger.log(
      `Sync RH→TradeScore: ${resultado.criados} criados, ${resultado.atualizados} atualizados, ` +
        `${resultado.desativados} desativados, ${resultado.semAcesso} sem acesso`,
    );
    return resultado;
  }
}
