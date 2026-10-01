import { UserRole } from '@prisma/client';
import {
  resolveRoleRh,
  resolveStatusRh,
  resolveDepartmentRh,
  resolveAcessoRh,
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
  // Cobranca nao e gestor no TradeScore — e desde 22/09/2026 nem entra.
  it('nao da acesso a chefia de outras areas', () => {
    expect(
      resolveRoleRh(
        colaborador({ area: 'Operacional', cargo: { titulo: 'Gerente Operacional', nivel_hierarquico: 2 } }),
      ),
    ).toBeNull();
  });

  it('nao da acesso quando nao ha cargo', () => {
    expect(resolveRoleRh(colaborador({ cargo: null }))).toBeNull();
  });

  it('nao quebra com area e setor nulos', () => {
    expect(resolveRoleRh(colaborador({ area: null, setor: null, cargo: null }))).toBeNull();
  });

  /**
   * A mudanca de 22/09/2026. Antes o fallback era OPERATOR e qualquer pessoa da
   * empresa que existisse no RH entrava — 117 dos 137 colaboradores. Acesso
   * passou a ser lista fechada de 20 pessoas.
   */
  describe('acesso e lista fechada', () => {
    it.each([
      ['Operacional', 'Aldeia'],
      ['Operacional', 'Tribo'],
      ['Operacional', 'Perpétuos'],
      ['Operacional', 'Presencial'],
      ['Vendas', null],
      ['Comunicação', null],
      ['Recursos Humanos', null],
      ['Jurídico', null],
      ['Marketing', null],
      ['Administrativo', null],
    ])('area %s / setor %s nao tem acesso', (area, setor) => {
      expect(resolveRoleRh(colaborador({ area, setor }))).toBeNull();
    });

    it('CFO e ADMIN, mesmo fora de T&D e Cobranca', () => {
      expect(
        resolveRoleRh(
          colaborador({ area: 'Administrativo', setor: 'Financeiro', cargo: { titulo: 'CFO', nivel_hierarquico: 1 } }),
        ),
      ).toBe(UserRole.ADMIN);
    });

    it('Gerente Financeiro e ADMIN', () => {
      expect(
        resolveRoleRh(
          colaborador({ area: 'Administrativo', setor: 'Financeiro', cargo: { titulo: 'Gerente Financeiro', nivel_hierarquico: 2 } }),
        ),
      ).toBe(UserRole.ADMIN);
    });

    it('compara o cargo sem caixa', () => {
      expect(
        resolveRoleRh(colaborador({ cargo: { titulo: '  gerente financeiro ', nivel_hierarquico: 2 } })),
      ).toBe(UserRole.ADMIN);
    });

    // O vizinho de mesa do CFO, no mesmo setor, nao herda nada.
    it('Analista Financeiro do mesmo setor NAO tem acesso', () => {
      expect(
        resolveRoleRh(
          colaborador({ area: 'Administrativo', setor: 'Financeiro', cargo: { titulo: 'Analista Financeiro', nivel_hierarquico: 0 } }),
        ),
      ).toBeNull();
    });

    it('assistente de cobranca tem acesso como OPERATOR', () => {
      expect(
        resolveRoleRh(
          colaborador({ setor: 'Cobrança', cargo: { titulo: 'Assistente de cobrança', nivel_hierarquico: 0 } }),
        ),
      ).toBe(UserRole.OPERATOR);
    });
  });
});

/**
 * Lider do setor = cargo de chefia no RH. Ate 01/10/2026 o campo so era escrito
 * pelo sync do TradeSpot, parado desde a migracao: o valor ficou congelado.
 * E ele que decide quem recebe o pedido de aprovacao de desconto.
 */
describe('resolveAcessoRh — lider do setor', () => {
  it.each([
    ['Coordenador de cobranca', 3],
    ['Supervisor de cobranca', 4],
  ])('chefia da Cobranca (%s) e lider', (titulo, nivel) => {
    const r = resolveAcessoRh(colaborador({ setor: 'Cobrança', cargo: { titulo, nivel_hierarquico: nivel } }));
    expect(r).toMatchObject({ role: UserRole.MANAGER, isSectorLead: true });
  });

  it('assistente da Cobranca nao e lider', () => {
    const r = resolveAcessoRh(colaborador({ setor: 'Cobrança', cargo: { titulo: 'Assistente de cobrança', nivel_hierarquico: 0 } }));
    expect(r).toMatchObject({ role: UserRole.OPERATOR, isSectorLead: false });
  });

  // Gerente Operacional e chefia no RH, mas nao entra no TradeScore: rotear
  // pedido de aprovacao para ele seria mandar trabalho a quem nao acessa.
  it('chefia SEM acesso nunca e lider', () => {
    const r = resolveAcessoRh(
      colaborador({ area: 'Operacional', cargo: { titulo: 'Gerente Operacional', nivel_hierarquico: 2 } }),
    );
    expect(r).toMatchObject({ temAcesso: false, isSectorLead: false });
  });

  it('chefia desligada no RH nao e lider', () => {
    const r = resolveAcessoRh(
      colaborador({ setor: 'Cobrança', status: 'desligado', cargo: { titulo: 'Coordenador de cobrança', nivel_hierarquico: 3 } }),
    );
    expect(r.isSectorLead).toBe(false);
  });
});

describe('resolveAcessoRh', () => {
  it('quem tem papel e esta ativo no RH entra', () => {
    const r = resolveAcessoRh(colaborador({ area: 'T&D' }));
    expect(r).toEqual({ role: UserRole.DEV, status: 'ACTIVE', temAcesso: true, isSectorLead: false });
  });

  it('quem esta fora dos grupos vira INACTIVE', () => {
    const r = resolveAcessoRh(colaborador({ area: 'Vendas' }));
    expect(r.temAcesso).toBe(false);
    expect(r.status).toBe('INACTIVE');
  });

  // Desligado no RH nao entra nem sendo de T&D.
  it('desligado no RH vira INACTIVE mesmo com papel', () => {
    const r = resolveAcessoRh(colaborador({ area: 'T&D', status: 'desligado' }));
    expect(r.temAcesso).toBe(false);
    expect(r.status).toBe('INACTIVE');
  });

  /**
   * Sem acesso grava OPERATOR e nao o papel que a pessoa teria: se alguem
   * reativar a conta na mao, ela nao pode herdar um papel que a regra nunca
   * concedeu.
   */
  it('quem nao tem acesso fica com OPERATOR, nao com papel herdado', () => {
    const r = resolveAcessoRh(
      colaborador({ area: 'Operacional', cargo: { titulo: 'Gerente Operacional', nivel_hierarquico: 2 } }),
    );
    expect(r.role).toBe(UserRole.OPERATOR);
    expect(r.status).toBe('INACTIVE');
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

/**
 * Decisao do RH de 01/10/2026: so o desligamento bloqueia. Ate entao a regra
 * era "so 'ativo' libera", e barrava quem estava em onboarding — justamente
 * quem precisa do TradeScore para terminar a integracao.
 */
describe('resolveStatusRh', () => {
  it.each(['ativo', 'Ativo', ' ATIVO ', 'em_onboarding', 'ferias', 'férias', 'afastado', 'licenca', 'licença'])(
    '%s -> ACTIVE',
    (s) => {
      expect(resolveStatusRh(s)).toBe('ACTIVE');
    },
  );

  it.each(['desligado', 'Desligado', ' DESLIGADO '])('%s -> INACTIVE', (s) => {
    expect(resolveStatusRh(s)).toBe('INACTIVE');
  });

  // Registro sem status: nao da para afirmar que a pessoa nao esta desligada.
  it.each(['', '   ', null, undefined])('status vazio (%p) -> INACTIVE', (s) => {
    expect(resolveStatusRh(s as any)).toBe('INACTIVE');
  });
});

describe('resolveAcessoRh — onboarding', () => {
  it('quem esta em onboarding na Cobranca entra como operador', () => {
    const r = resolveAcessoRh(
      colaborador({ setor: 'Cobrança', status: 'em_onboarding', cargo: { titulo: 'Assistente de cobrança', nivel_hierarquico: 0 } }),
    );
    expect(r).toMatchObject({ temAcesso: true, status: 'ACTIVE', role: UserRole.OPERATOR });
  });

  it('quem esta em onboarding no T&D entra como DEV', () => {
    const r = resolveAcessoRh(colaborador({ area: 'T&D', status: 'em_onboarding' }));
    expect(r).toMatchObject({ temAcesso: true, role: UserRole.DEV });
  });

  // O status libera, mas nao concede papel: fora dos grupos continua sem acesso.
  it('onboarding fora dos grupos com acesso continua sem acesso', () => {
    const r = resolveAcessoRh(colaborador({ area: 'Vendas', status: 'em_onboarding' }));
    expect(r.temAcesso).toBe(false);
  });

  it('desligado no T&D perde o acesso', () => {
    expect(resolveAcessoRh(colaborador({ area: 'T&D', status: 'desligado' })).temAcesso).toBe(false);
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
