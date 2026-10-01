import { SyncRhUsersUseCase } from './sync-rh-users.use-case';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { RhUserLookupService } from '../../auth/infra/rh-user-lookup.service';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { RhColaborador } from '../../auth/domain/resolve-role-rh';

const colab = (over: Partial<RhColaborador>): RhColaborador => ({
  email: 'x@tradestars.com.br',
  nome: 'Pessoa',
  status: 'ativo',
  area: null,
  setor: null,
  cargo: { titulo: 'Analista', nivel_hierarquico: 0 },
  ...over,
});

function montar(rh: RhColaborador[] | null, locais: any[] = []) {
  const prisma = {
    user: {
      findMany: jest.fn().mockResolvedValue(locais),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const lookup = { listarColaboradores: jest.fn().mockResolvedValue(rh) };
  const useCase = new SyncRhUsersUseCase(
    prisma as unknown as PrismaService,
    lookup as unknown as RhUserLookupService,
    new TtlCacheService(),
  );
  return { useCase, prisma };
}

describe('SyncRhUsersUseCase', () => {
  /**
   * O motivo de o caso de uso existir. Em 22/09/2026 a tela de usuarios
   * mostrava 15 de 20: o CFO, o Gerente Financeiro e o time de BI tinham acesso
   * pelo RH mas nunca haviam logado, entao nao existiam na tabela.
   */
  it('cria conta para quem tem acesso e nunca logou', async () => {
    const { useCase, prisma } = montar([
      colab({ email: 'bi@tradestars.com.br', nome: 'Lucas', area: 'T&D' }),
      colab({ email: 'adm@tradestars.com.br', nome: 'Roberto', setor: 'Financeiro', cargo: { titulo: 'CFO', nivel_hierarquico: 1 } }),
    ]);

    const r = await useCase.execute();

    expect(r.criados).toBe(2);
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: 'bi@tradestars.com.br', role: 'DEV', status: 'ACTIVE', department: 'T&D', passwordHash: '' }),
    });
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: 'adm@tradestars.com.br', role: 'ADMIN' }),
    });
  });

  // A tabela local e de quem usa o sistema, nao um espelho do RH inteiro.
  it('NAO cria conta para quem nao tem acesso', async () => {
    const { useCase, prisma } = montar([colab({ email: 'vendas@tradestars.com.br', area: 'Vendas' })]);

    const r = await useCase.execute();

    expect(r.criados).toBe(0);
    expect(r.semAcesso).toBe(1);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('corrige papel e setor de quem ja existe com dado velho', async () => {
    // di02: gravado como OPERATOR/Perpetuos pelo TradeSpot, o RH diz T&D.
    const { useCase, prisma } = montar(
      [colab({ email: 'di02@tradestars.com.br', nome: 'Luan', area: 'T&D' })],
      [{ id: 'u1', email: 'di02@tradestars.com.br', name: 'Luan', role: 'OPERATOR', status: 'ACTIVE', department: 'Perpétuos' }],
    );

    const r = await useCase.execute();

    expect(r.atualizados).toBe(1);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: expect.objectContaining({ role: 'DEV', department: 'T&D' }),
    });
  });

  it('nao grava nada quando o usuario ja esta alinhado', async () => {
    const { useCase, prisma } = montar(
      [colab({ email: 'di05@tradestars.com.br', nome: 'Otavio', area: 'T&D' })],
      [{ id: 'u5', email: 'di05@tradestars.com.br', name: 'Otavio', role: 'DEV', status: 'ACTIVE', department: 'T&D', isSectorLead: false }],
    );

    const r = await useCase.execute();

    expect(r).toMatchObject({ criados: 0, atualizados: 0, desativados: 0 });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  /**
   * O agendador roda sem `desativarSemAcesso`: criar e corrigir e aditivo,
   * desativar tira gente do sistema. Esse corte nao pode acontecer sozinho.
   */
  describe('desativacao', () => {
    const cenario = () =>
      montar(
        [colab({ email: 'vendas@tradestars.com.br', area: 'Vendas' })],
        [
          { id: 'v1', email: 'vendas@tradestars.com.br', name: 'V', role: 'OPERATOR', status: 'ACTIVE', department: 'Closer' },
          { id: 'g1', email: 'fora-do-rh@tradestars.com.br', name: 'G', role: 'DEV', status: 'ACTIVE', department: 'TEI' },
        ],
      );

    it('por padrao nao desativa ninguem', async () => {
      const { useCase, prisma } = cenario();

      const r = await useCase.execute();

      expect(r.desativados).toBe(0);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('com a opcao, desativa quem perdeu acesso E quem sumiu do RH', async () => {
      const { useCase, prisma } = cenario();

      const r = await useCase.execute({ desativarSemAcesso: true });

      expect(r.desativados).toBe(2);
      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'v1' }, data: { status: 'INACTIVE' } });
      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'g1' }, data: { status: 'INACTIVE' } });
    });
  });

  // Falha de leitura do RH nao pode virar "ninguem tem acesso" — seria
  // desativar a empresa inteira por um erro de rede.
  it('recusa rodar quando o RH nao responde, sem tocar no banco', async () => {
    const { useCase, prisma } = montar(null);

    await expect(useCase.execute({ desativarSemAcesso: true })).rejects.toThrow(/RH/);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  describe('lider do setor', () => {
    it('marca a chefia da Cobranca como lider', async () => {
      const { useCase, prisma } = montar(
        [colab({ email: 'sup@empresa.test', nome: 'Alice', setor: 'Cobrança', cargo: { titulo: 'Supervisor de cobrança', nivel_hierarquico: 4 } })],
        [{ id: 'a1', email: 'sup@empresa.test', name: 'Alice', role: 'MANAGER', status: 'ACTIVE', department: 'Cobrança', isSectorLead: false }],
      );

      await useCase.execute();

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: expect.objectContaining({ isSectorLead: true }),
      });
    });

    /**
     * Em 01/10/2026 havia quatro gestores de outros setores, ja sem acesso,
     * ainda marcados como lideres. Desmarcar nao e desativar: acontece mesmo
     * sem a opcao de corte.
     */
    it('desmarca quem perdeu o acesso, mesmo sem desativar', async () => {
      const { useCase, prisma } = montar(
        [colab({ email: 'ger@empresa.test', area: 'Operacional', cargo: { titulo: 'Gerente Operacional', nivel_hierarquico: 2 } })],
        [{ id: 'g1', email: 'ger@empresa.test', name: 'G', role: 'MANAGER', status: 'ACTIVE', department: 'Tribo', isSectorLead: true }],
      );

      const r = await useCase.execute({ desativarSemAcesso: false });

      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'g1' }, data: { isSectorLead: false } });
      expect(r.desativados).toBe(0);
      expect(prisma.user.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'INACTIVE' } }));
    });
  });
});
