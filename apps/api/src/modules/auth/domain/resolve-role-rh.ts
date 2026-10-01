import { UserRole } from '@prisma/client';

/**
 * Traduz a estrutura do sistema de RH nos papéis do TradeScore.
 *
 * Substitui as regras do TradeSpot (src/scripts/resolve-role.ts), que liam
 * `sector` e `role` de uma única tabela. O RH modela isso em quatro tabelas —
 * `colaboradores` aponta para `areas`, `setores` e `cargos` —, e os valores são
 * outros: não existe setor "TEI", e o time de tecnologia é identificado pela
 * ÁREA "T&D" (ex-TEI).
 *
 * Medido em 21/09/2026 sobre os 137 colaboradores:
 *   área "T&D"                          → 12 pessoas, todas desenvolvimento
 *   setor "Cobrança" com cargo de chefia → 2 (Coordenador e Supervisor)
 *   todos com status 'ativo' (em 01/10/2026: os 138, ainda todos 'ativo')
 */

/** Área que concentra o time de tecnologia — antigo setor TEI. */
export const AREA_TECNOLOGIA = 'T&D';

/** Área/setor da operação de cobrança, onde ficam os gestores do TradeScore. */
export const SETOR_COBRANCA = 'Cobrança';

/**
 * Acesso total por email, independente do que o RH diga. O papel do CEO não
 * decorre de cargo — ele precisa entrar em tudo, e o RH o classifica como
 * qualquer outro nível 1.
 */
export const CEO_EMAIL = 'pipo@tradestars.com.br';

/**
 * Hierarquia do RH, conferida nos 57 cargos: 1 é o topo (CEO, Diretoria, CFO),
 * 2 gerência, 3 coordenação, 4 supervisão, e 0 é individual — quem não tem
 * subordinado. A numeração não é ordinal, então a checagem é de pertinência ao
 * conjunto 1..4 e não "maior que zero".
 */
const NIVEIS_DE_CHEFIA = new Set([1, 2, 3, 4]);

export interface RhCargo {
  titulo: string | null;
  nivel_hierarquico: number | null;
}

export interface RhColaborador {
  email: string;
  nome: string | null;
  status: string | null;
  area: string | null;
  setor: string | null;
  cargo: RhCargo | null;
}

export function ehChefia(cargo: RhCargo | null): boolean {
  const nivel = cargo?.nivel_hierarquico;
  return nivel !== null && nivel !== undefined && NIVEIS_DE_CHEFIA.has(nivel);
}

/**
 * Cargos que respondem pelo financeiro da empresa e recebem acesso total.
 * Comparados sem caixa; são títulos únicos no RH (uma pessoa cada).
 */
export const CARGOS_ADMIN = new Set(['cfo', 'gerente financeiro']);

/**
 * Ordem das regras, da mais específica para a mais geral:
 *
 * 1. CEO por email — não depende do RH
 * 2. CFO e Gerente Financeiro por cargo → ADMIN
 * 3. área T&D → DEV, para todos os 12, inclusive BI, UX e a coordenação
 *    (decisão de 21/09/2026 reafirmada em 22/09: "todos são desenvolvedores")
 * 4. Cobrança → MANAGER se for chefia (níveis 1..4), senão OPERATOR
 * 5. resto → SEM ACESSO
 *
 * O `null` do passo 5 é a mudança de 22/09/2026. Antes o fallback era OPERATOR,
 * o que dava acesso a qualquer pessoa da empresa que aparecesse no RH — 117 dos
 * 137 colaboradores. Agora acesso é lista fechada: T&D, Cobrança, CEO, CFO e
 * Gerente Financeiro, 20 pessoas.
 *
 * Consequência medida e aceita: os 53 operadores de Operacional (Aldeia, Tribo,
 * Perpétuos, Presencial) e Vendas perdem acesso, e a operação passa de 58 para
 * 5 operadores. Os dados que eles criaram continuam no banco — o que sai é a
 * entrada no sistema, não o histórico.
 *
 * Chefia FORA da Cobrança (Gerente Operacional, Supervisor de Vendas) não vira
 * MANAGER nem OPERATOR: fica sem acesso. Gestor no TradeScore é papel da
 * operação de cobrança, não reflexo do organograma.
 */
export function resolveRoleRh(colaborador: RhColaborador): UserRole | null {
  const email = (colaborador.email ?? '').toLowerCase();
  if (email === CEO_EMAIL) return UserRole.ADMIN;

  const cargo = (colaborador.cargo?.titulo ?? '').trim().toLowerCase();
  if (CARGOS_ADMIN.has(cargo)) return UserRole.ADMIN;

  if (colaborador.area === AREA_TECNOLOGIA) return UserRole.DEV;

  const naCobranca =
    colaborador.setor === SETOR_COBRANCA || colaborador.area === SETOR_COBRANCA;
  if (naCobranca) return ehChefia(colaborador.cargo) ? UserRole.MANAGER : UserRole.OPERATOR;

  return null;
}

/**
 * Só o desligamento bloqueia. Decisão do RH de 01/10/2026: quem está em
 * onboarding já usa os sistemas do setor — e precisa do TradeScore justamente
 * para terminar a integração. É o mesmo critério do TradeSync.
 *
 * Até essa data a regra era o inverso, "só 'ativo' libera", e barrava
 * `em_onboarding`. Pela regra nova também passam férias, afastamento e licença:
 * o que tira o acesso é o desligamento, não a ausência temporária.
 *
 * Uma exceção, de propósito: status vazio ou ausente BLOQUEIA. Registro sem
 * status é defeito de cadastro, e não dá para afirmar que a pessoa não está
 * desligada — numa regra de acesso, a dúvida fecha a porta. Medido em
 * 01/10/2026: nenhum dos 138 colaboradores estava nessa situação.
 */
export function resolveStatusRh(status: string | null): 'ACTIVE' | 'INACTIVE' {
  const valor = (status ?? '').trim().toLowerCase();
  if (!valor) return 'INACTIVE';
  return valor === 'desligado' ? 'INACTIVE' : 'ACTIVE';
}

/**
 * Papel e status juntos, que é como o espelho local precisa deles.
 *
 * São duas condições independentes para entrar: estar ativo no RH E estar num
 * dos grupos com acesso. Quem falha em qualquer uma vira INACTIVE, e o login
 * recusa com "Sua conta não está ativa" (ver SamlAuthUseCase).
 *
 * `role` nunca é nulo aqui porque a coluna do banco não aceita nulo. Para quem
 * não tem acesso vai OPERATOR como valor neutro — é inofensivo, porque INACTIVE
 * impede o login antes de qualquer verificação de papel. Guardar o papel real
 * seria pior: se alguém reativasse a conta na mão, herdaria um papel que a
 * regra nunca concedeu.
 */
export function resolveAcessoRh(colaborador: RhColaborador): {
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE';
  temAcesso: boolean;
  isSectorLead: boolean;
} {
  const role = resolveRoleRh(colaborador);
  const ativoNoRh = resolveStatusRh(colaborador.status) === 'ACTIVE';
  const temAcesso = role !== null && ativoNoRh;
  return {
    role: role ?? UserRole.OPERATOR,
    status: temAcesso ? 'ACTIVE' : 'INACTIVE',
    temAcesso,
    // Líder do setor = cargo de chefia no RH (níveis 1 a 4), mesma régua que faz
    // a chefia da Cobrança virar MANAGER ("os manager serão os líderes da
    // cobrança", 21/09/2026). É quem recebe o pedido de aprovação de desconto
    // acima do limite (ver NotificationsService.notifySectorLeads).
    //
    // Até 01/10/2026 este campo só era escrito pelo sync do TradeSpot, que deixou
    // de rodar na migração para o RH: o valor ficou congelado. Na Cobrança,
    // marcava só a coordenadora; quatro gestores de outros setores, já sem
    // acesso, seguiam marcados como líderes.
    //
    // Sem acesso, nunca é líder: o campo serve para rotear trabalho a quem entra
    // no sistema.
    isSectorLead: temAcesso && ehChefia(colaborador.cargo),
  };
}

/**
 * Setor gravado no espelho local. O TradeScore usa esse campo para identificar
 * o pessoal da Cobrança (filtro de usuários do dashboard, roteamento de
 * aprovação), então o setor do RH é o valor correto — e, para T&D, onde não há
 * setor preenchido, cai na área, senão o campo ficaria nulo para todo o time.
 */
export function resolveDepartmentRh(colaborador: RhColaborador): string | null {
  return colaborador.setor ?? colaborador.area ?? null;
}
