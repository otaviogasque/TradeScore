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
 *   nenhum registro com status != 'ativo'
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
 * Ordem das regras, da mais específica para a mais geral:
 *
 * 1. CEO por email — não depende do RH
 * 2. área T&D → DEV, para todos, inclusive quem é chefia lá (decisão de
 *    21/09/2026: "todos são desenvolvedores")
 * 3. chefia da Cobrança → MANAGER ("os manager serão os líderes da cobrança")
 * 4. resto → OPERATOR
 *
 * O que essa ordem implica, e que vale saber: quem é chefia FORA da Cobrança
 * (Gerente Operacional, Supervisor de Vendas...) fica OPERATOR. Foi a regra
 * pedida — gestor no TradeScore é papel da operação de cobrança, não reflexo do
 * organograma.
 */
export function resolveRoleRh(colaborador: RhColaborador): UserRole {
  const email = (colaborador.email ?? '').toLowerCase();
  if (email === CEO_EMAIL) return UserRole.ADMIN;

  if (colaborador.area === AREA_TECNOLOGIA) return UserRole.DEV;

  const naCobranca =
    colaborador.setor === SETOR_COBRANCA || colaborador.area === SETOR_COBRANCA;
  if (naCobranca && ehChefia(colaborador.cargo)) return UserRole.MANAGER;

  return UserRole.OPERATOR;
}

/**
 * O RH tem `status` textual e as colunas de desligamento. Só 'ativo' libera
 * acesso: qualquer outro valor (ou ausência) desativa o espelho local, que é o
 * comportamento que se espera de um desligamento refletir no sistema.
 */
export function resolveStatusRh(status: string | null): 'ACTIVE' | 'INACTIVE' {
  return (status ?? '').trim().toLowerCase() === 'ativo' ? 'ACTIVE' : 'INACTIVE';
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
