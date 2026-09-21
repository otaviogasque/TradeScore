import { UserRole } from '@prisma/client';
import {
  resolveRoleRh,
  resolveStatusRh,
  resolveDepartmentRh,
  ehChefia,
  CEO_EMAIL,
} from './resolve-role-rh';

function colaborador(over: Partial<Parameters<typeof resolveRoleRh>[0]> = {}) {
  return {
    email: 'pessoa@tradestars.com.br',
    nome: 'Pessoa',
    status: 'ativo',
    area: null,
    setor: null,
    cargo: { titulo: 'Analista', nivel_hierarquico: 0 },
    ...over,
  };
}

describe('resolveRoleRh', () => {
  it('da ADMIN ao CEO por email, independente do cargo', () => {
    expect(resolveRoleRh(colaborador({ email: CEO_EMAIL, area: 'Vendas' }))).toBe(UserRole.ADMIN);
  });

  it('reconhece o CEO mesmo com email em caixa alta', () => {
    expect(resolveRoleRh(colaborador({ email: CEO_EMAIL.toUpperCase() }))).toBe(UserRole.ADMIN);
  });

  // "O setor TEI virou TED, pode por todos do ted ai dentro, todos sao
  // desenvolvedores" — a area no RH e T&D.
  it.each([
    'Desenvolvedor de software',
    'UX designer',
    'Security tester',
    'Desenvolvimento de automacoes',
    'Desenvolvedor power bi',
  ])('da DEV a quem esta na area T&D, cargo %s', (titulo) => {
    expect(
      resolveRoleRh(colaborador({ area: 'T&D', cargo: { titulo, nivel_hierarquico: 0 } })),
    ).toBe(UserRole.DEV);
  });

  it('da DEV tambem a quem e chefia dentro da T&D', () => {
    expect(
      resolveRoleRh(
        colaborador({ area: 'T&D', cargo: { titulo: 'Coordenadora de TEI', nivel_hierarquico: 3 } }),
      ),
    ).toBe(UserRole.DEV);
  });

  // "Os manager serao os lideres da cobranca".
  it.each([
    ['Coordenador de cobranca', 3],
    ['Supervisor de cobranca', 4],
  ])('da MANAGER a chefia da Cobranca: %s (nivel %i)', (titulo, nivel) => {
    expect(
      resolveRoleRh(
        colaborador({ setor: 'Cobrança', cargo: { titulo, nivel_hierarquico: nivel as number } }),
      ),
    ).toBe(UserRole.MANAGER);
  });

  it.each([
    'Assistente de cobranca',
    'Auxiliar financeiro',
  ])('da OPERATOR a quem esta na Cobranca sem ser chefia: %s', (titulo) => {
    expect(
      resolveRoleRh(colaborador({ setor: 'Cobrança', cargo: { titulo, nivel_hierarquico: 0 } })),
    ).toBe(UserRole.OPERATOR);
  });

  // Consequencia da regra pedida, registrada de proposito: chefia fora da
  // Cobranca NAO e gestor no TradeScore.
  it('da OPERATOR a chefia de outras areas', () => {
    expect(
      resolveRoleRh(
        colaborador({ area: 'Operacional', cargo: { titulo: 'Gerente Operacional', nivel_hierarquico: 2 } }),
      ),
    ).toBe(UserRole.OPERATOR);
  });

  it('da OPERATOR quando nao ha cargo', () => {
    expect(resolveRoleRh(colaborador({ cargo: null }))).toBe(UserRole.OPERATOR);
  });

  it('nao quebra com area e setor nulos', () => {
    expect(resolveRoleRh(colaborador({ area: null, setor: null, cargo: null }))).toBe(
      UserRole.OPERATOR,
    );
  });
});

describe('ehChefia', () => {
  it.each([1, 2, 3, 4])('nivel %i e chefia', (n) => {
    expect(ehChefia({ titulo: 'x', nivel_hierarquico: n })).toBe(true);
  });

  // Nivel 0 e individual, nao "acima de todos" — a numeracao do RH nao e
  // ordinal, e tratar 0 como topo inverteria a hierarquia inteira.
  it('nivel 0 nao e chefia', () => {
    expect(ehChefia({ titulo: 'Analista', nivel_hierarquico: 0 })).toBe(false);
  });

  it.each([null, undefined])('nivel %s nao e chefia', (n) => {
    expect(ehChefia({ titulo: 'x', nivel_hierarquico: n as any })).toBe(false);
  });

  it('cargo nulo nao e chefia', () => {
    expect(ehChefia(null)).toBe(false);
  });
});

describe('resolveStatusRh', () => {
  it.each(['ativo', 'Ativo', ' ATIVO '])('%s -> ACTIVE', (s) => {
    expect(resolveStatusRh(s)).toBe('ACTIVE');
  });

  it.each(['inativo', 'desligado', 'afastado', '', null])('%s -> INACTIVE', (s) => {
    expect(resolveStatusRh(s as any)).toBe('INACTIVE');
  });
});

describe('resolveDepartmentRh', () => {
  it('prefere o setor', () => {
    expect(resolveDepartmentRh(colaborador({ setor: 'Cobrança', area: 'Administrativo' }))).toBe(
      'Cobrança',
    );
  });

  // O time de T&D nao tem setor preenchido; sem o fallback o campo ficaria
  // nulo para as 12 pessoas.
  it('cai na area quando nao ha setor', () => {
    expect(resolveDepartmentRh(colaborador({ setor: null, area: 'T&D' }))).toBe('T&D');
  });

  it('devolve null quando nao ha nem setor nem area', () => {
    expect(resolveDepartmentRh(colaborador({ setor: null, area: null }))).toBeNull();
  });
});
