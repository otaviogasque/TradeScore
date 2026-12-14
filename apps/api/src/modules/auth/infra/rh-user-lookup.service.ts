import { Injectable, Logger } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import {
  RhColaborador,
  resolveDepartmentRh,
  resolveAcessoRh,
} from '../domain/resolve-role-rh';
import { SpotLookupResult } from './spot-user-lookup.service';

/**
 * Consulta o sistema de RH (Supabase) — nova fonte de verdade para
 * nome/setor/papel/status do usuário, substituindo o TradeSpot.
 *
 * Devolve o MESMO shape do SpotUserLookupService (SpotLookupResult), de
 * propósito: os consumidores — AuthRepository.findOrCreateBySaml e
 * UpdateUserUseCase — não precisam saber de onde vem o dado, e voltar para o
 * Spot é trocar a classe no módulo, sem tocar em regra de negócio.
 *
 * A distinção entre "confirmado que não existe" (not_found) e "não conseguimos
 * confirmar" (unavailable) é preservada porque dela depende o comportamento de
 * desativação: só o primeiro caso desativa o espelho local. Uma falha de rede
 * não pode ser lida como demissão.
 */

/**
 * Nome de exibição — a mesma regra do TradeCrew (`src/dominio/nome.js`): com
 * `usa_nome_social` ligado, o nome social é o nome da pessoa em todo sistema, e
 * o de registro não aparece. Vale para o login e para a sincronização.
 */
function nomeExibido(c: { nome?: string | null; nome_social?: string | null; usa_nome_social?: boolean | null }): string | null {
  const social = c.nome_social?.trim();
  return (c.usa_nome_social && social) || c.nome || null;
}

const LOOKUP_CACHE_TTL_MS = 2 * 60_000;
const CATALOGO_CACHE_TTL_MS = 10 * 60_000;
const CATALOGO_CACHE_KEY = 'rh-catalogo';

interface Catalogo {
  areaPorId: Map<string, string>;
  setorPorId: Map<string, string>;
  cargoPorId: Map<string, { titulo: string | null; nivel_hierarquico: number | null }>;
}

@Injectable()
export class RhUserLookupService {
  private readonly logger = new Logger(RhUserLookupService.name);

  constructor(private readonly cache: TtlCacheService) {}

  async lookup(email: string): Promise<SpotLookupResult> {
    const chave = `rh-user:${email.toLowerCase()}`;
    const resultado = await this.cache.getOrSet(chave, LOOKUP_CACHE_TTL_MS, () => this.lookupLive(email));
    // Falha de infraestrutura não fica no cache: a próxima tentativa consulta o
    // RH de novo, em vez de repetir "indisponível" por 2 minutos (14/12/2026).
    if (!resultado.found && resultado.reason === 'unavailable') this.esquecer(chave);
    return resultado;
  }

  /**
   * TODOS os colaboradores do RH, já com área/setor/cargo resolvidos por nome.
   *
   * O `lookup` acima responde por e-mail, um por vez, e serve ao login. Isto
   * serve ao sentido contrário: manter o espelho local alinhado sem depender de
   * ninguém logar. Sem isso, quem ganha acesso no RH só passa a existir no
   * TradeScore no dia em que entrar pela primeira vez — em 22/09/2026 eram 5
   * pessoas invisíveis na tela de usuários, entre elas o CFO e o time de BI.
   *
   * Sem cache, de propósito: é chamado por sincronização, não por requisição de
   * usuário, e sincronizar com dado velho anula o motivo de sincronizar.
   */
  async listarColaboradores(): Promise<RhColaborador[] | null> {
    const supabase = this.cliente();
    if (!supabase) {
      this.logger.warn('RH_SUPABASE_URL / RH_SUPABASE_KEY não configurados — sincronização ignorada');
      return null;
    }

    const cat = await this.catalogo();
    if (!cat) return null;

    const { data, error } = await supabase
      .from('colaboradores')
      .select('email, nome, nome_social, usa_nome_social, status, area_id, setor_id, cargo_id');

    if (error) {
      this.logger.error(`Falha ao listar colaboradores do RH: ${error.message}`);
      return null;
    }

    return (data ?? [])
      .filter((c: any) => (c.email ?? '').trim().length > 0)
      .map((c: any) => ({
        email: String(c.email).trim().toLowerCase(),
        nome: nomeExibido(c),
        status: c.status,
        area: cat.areaPorId.get(c.area_id) ?? null,
        setor: cat.setorPorId.get(c.setor_id) ?? null,
        cargo: cat.cargoPorId.get(c.cargo_id) ?? null,
      }));
  }

  private cliente() {
    const url = process.env.RH_SUPABASE_URL;
    const key = process.env.RH_SUPABASE_KEY;
    if (!url || !key) return null;
    return createClient(url, key);
  }

  /**
   * Áreas, setores e cargos são tabelas pequenas (15, 7 e 57 linhas) e mudam
   * raramente — buscar as três a cada login seria três chamadas externas por
   * requisição. Cacheadas por 10min, contra 2min do colaborador, porque
   * mudança de organograma é mais lenta que mudança de pessoa.
   *
   * Até 14/12/2026 a falha ficava no cache por 10 minutos: uma oscilação do RH
   * fazia toda sincronização e todo login que precisasse do catálogo falhar por
   * 10 minutos, sem nem tentar o RH de novo. Medido em 14/12: 7 cliques em
   * "Sincronizar agora" falharam em sequência (18:05 a 18:06). Agora só o
   * catálogo lido com sucesso fica no cache.
   */
  private async catalogo(): Promise<Catalogo | null> {
    const cat = await this.catalogoEmCache();
    if (!cat) this.esquecer(CATALOGO_CACHE_KEY);
    return cat;
  }

  private esquecer(chave: string): void {
    this.cache.invalidate(chave);
  }

  private catalogoEmCache(): Promise<Catalogo | null> {
    return this.cache.getOrSet(CATALOGO_CACHE_KEY, CATALOGO_CACHE_TTL_MS, async () => {
      const supabase = this.cliente();
      if (!supabase) return null;

      const [areas, setores, cargos] = await Promise.all([
        supabase.from('areas').select('id, nome'),
        supabase.from('setores').select('id, nome'),
        supabase.from('cargos').select('id, titulo, nivel_hierarquico'),
      ]);

      const erro = areas.error ?? setores.error ?? cargos.error;
      if (erro) {
        this.logger.error(`Falha ao carregar catálogo do RH: ${erro.message}`);
        return null;
      }

      return {
        areaPorId: new Map((areas.data ?? []).map((a: any) => [a.id, a.nome])),
        setorPorId: new Map((setores.data ?? []).map((s: any) => [s.id, s.nome])),
        cargoPorId: new Map(
          (cargos.data ?? []).map((c: any) => [
            c.id,
            { titulo: c.titulo, nivel_hierarquico: c.nivel_hierarquico },
          ]),
        ),
      };
    });
  }

  private async lookupLive(email: string): Promise<SpotLookupResult> {
    const supabase = this.cliente();
    if (!supabase) {
      this.logger.warn(
        'RH_SUPABASE_URL / RH_SUPABASE_KEY não configurados — usando apenas dados locais',
      );
      return { found: false, reason: 'unavailable' };
    }

    const { data, error } = await supabase
      .from('colaboradores')
      .select('email, nome, nome_social, usa_nome_social, status, area_id, setor_id, cargo_id')
      .ilike('email', email)
      .maybeSingle();

    if (error) {
      this.logger.error(`Falha ao consultar o RH para ${email}: ${error.message}`);
      return { found: false, reason: 'unavailable' };
    }
    if (!data) return { found: false, reason: 'not_found' };

    const cat = await this.catalogo();
    if (!cat) {
      // Sem o catálogo não há como resolver papel: area/setor/cargo viriam
      // nulos e a pessoa cairia em OPERATOR por engano. Melhor declarar
      // indisponível e preservar o papel local do que rebaixar por falha de
      // infraestrutura.
      return { found: false, reason: 'unavailable' };
    }

    const colaborador: RhColaborador = {
      email: data.email,
      nome: nomeExibido(data),
      status: data.status,
      area: cat.areaPorId.get(data.area_id) ?? null,
      setor: cat.setorPorId.get(data.setor_id) ?? null,
      cargo: cat.cargoPorId.get(data.cargo_id) ?? null,
    };

    // `temAcesso` false cobre dois casos que o espelho local trata igual:
    // desligado no RH, e ativo mas fora dos grupos com acesso (T&D, Cobranca,
    // CEO, CFO, Gerente Financeiro). Os dois viram INACTIVE.
    const acesso = resolveAcessoRh(colaborador);
    if (!acesso.temAcesso) {
      this.logger.log(
        `${email} existe no RH mas nao tem acesso ao TradeScore ` +
          `(area=${colaborador.area ?? '-'}, setor=${colaborador.setor ?? '-'}, ` +
          `cargo=${colaborador.cargo?.titulo ?? '-'}, status=${colaborador.status ?? '-'})`,
      );
    }

    return {
      found: true,
      user: {
        name: colaborador.nome?.trim() || email,
        role: acesso.role,
        status: acesso.status,
        department: resolveDepartmentRh(colaborador),
        isSectorLead: acesso.isSectorLead,
      },
    };
  }
}
