import { SharedCacheService } from './shared-cache.service';
import { TtlCacheService } from './ttl-cache.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

/**
 * Um `shared_cache` de mentira, em memoria, com a mesma semantica das chamadas
 * do Prisma que o servico usa. Duas instancias do SharedCacheService apontando
 * para o mesmo banco falso e o que reproduz o cenario real: processos
 * diferentes, cache local proprio, banco em comum.
 */
function bancoFalso() {
  const linhas = new Map<string, { key: string; payload: any; expiresAt: Date }>();
  const prisma = {
    sharedCacheEntry: {
      findUnique: jest.fn(async ({ where }: any) => linhas.get(where.key) ?? null),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const atual = linhas.get(where.key);
        linhas.set(where.key, atual ? { ...atual, ...update } : create);
        return linhas.get(where.key);
      }),
      deleteMany: jest.fn(async ({ where }: any) => {
        let count = 0;
        for (const key of [...linhas.keys()]) {
          const casaPrefixo = where.key?.startsWith !== undefined && key.startsWith(where.key.startsWith);
          const vencida = where.expiresAt?.lte !== undefined && linhas.get(key)!.expiresAt <= where.expiresAt.lte;
          if (casaPrefixo || vencida) {
            linhas.delete(key);
            count++;
          }
        }
        return { count };
      }),
    },
  } as unknown as PrismaService;
  return { prisma, linhas };
}

const novoServico = (prisma: PrismaService) => new SharedCacheService(prisma, new TtlCacheService());

describe('SharedCacheService', () => {
  /**
   * O motivo de o servico existir. Antes o cache era um Map por processo: na
   * Vercel cada instancia nascia com ele vazio e recalculava tudo.
   */
  it('uma instancia aproveita o que a OUTRA calculou', async () => {
    const { prisma } = bancoFalso();
    const calcular = jest.fn().mockResolvedValue({ total: 42 });

    const a = novoServico(prisma);
    const b = novoServico(prisma);

    expect(await a.getOrSet('k', 60_000, calcular)).toEqual({ total: 42 });
    expect(await b.getOrSet('k', 60_000, calcular)).toEqual({ total: 42 });

    expect(calcular).toHaveBeenCalledTimes(1);
  });

  it('nao recalcula na mesma instancia', async () => {
    const { prisma } = bancoFalso();
    const calcular = jest.fn().mockResolvedValue(1);
    const s = novoServico(prisma);

    await s.getOrSet('k', 60_000, calcular);
    await s.getOrSet('k', 60_000, calcular);

    expect(calcular).toHaveBeenCalledTimes(1);
    // Segunda leitura veio do nivel local, sem ir ao banco.
    expect((prisma as any).sharedCacheEntry.findUnique).toHaveBeenCalledTimes(1);
  });

  it('recalcula quando a entrada do banco ja venceu', async () => {
    const { prisma, linhas } = bancoFalso();
    const calcular = jest.fn().mockResolvedValue('novo');

    linhas.set('k', { key: 'k', payload: 'velho', expiresAt: new Date(Date.now() - 1) });

    expect(await novoServico(prisma).getOrSet('k', 60_000, calcular)).toBe('novo');
    expect(calcular).toHaveBeenCalled();
  });

  it('invalidar por prefixo remove do banco e faz recalcular', async () => {
    const { prisma } = bancoFalso();
    const calcular = jest.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b');
    const s = novoServico(prisma);

    expect(await s.getOrSet('dashboard-stats:all', 60_000, calcular)).toBe('a');
    await s.invalidate('dashboard-stats');
    expect(await s.getOrSet('dashboard-stats:all', 60_000, calcular)).toBe('b');
  });

  it('invalidar numa instancia alcanca a outra', async () => {
    const { prisma } = bancoFalso();
    const calcular = jest.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b');

    const a = novoServico(prisma);
    const b = novoServico(prisma);

    await a.getOrSet('dashboard-stats:all', 60_000, calcular);
    await a.invalidate('dashboard-stats');

    // `b` nunca tinha lido essa chave, entao nao tem nivel local para mascarar.
    expect(await b.getOrSet('dashboard-stats:all', 60_000, calcular)).toBe('b');
  });

  /**
   * Cache nao e fonte de verdade: banco fora do ar significa recalcular, nunca
   * derrubar a tela nem a mutacao que disparou a invalidacao.
   */
  describe('quando o banco falha', () => {
    function prismaQuebrado() {
      return {
        sharedCacheEntry: {
          findUnique: jest.fn().mockRejectedValue(new Error('sem conexao')),
          upsert: jest.fn().mockRejectedValue(new Error('sem conexao')),
          deleteMany: jest.fn().mockRejectedValue(new Error('sem conexao')),
        },
      } as unknown as PrismaService;
    }

    it('ler falhando ainda devolve o valor calculado', async () => {
      const s = novoServico(prismaQuebrado());
      expect(await s.getOrSet('k', 60_000, async () => 'calculado')).toBe('calculado');
    });

    it('invalidar falhando nao propaga o erro', async () => {
      await expect(novoServico(prismaQuebrado()).invalidate('dashboard-stats')).resolves.toBeUndefined();
    });
  });

  // Duas instancias podem calcular a mesma chave ao mesmo tempo — nada as
  // coordena. A segunda a gravar nao pode quebrar por conflito de chave.
  it('duas gravacoes simultaneas da mesma chave nao quebram', async () => {
    const { prisma } = bancoFalso();
    const a = novoServico(prisma);
    const b = novoServico(prisma);

    const [x, y] = await Promise.all([
      a.getOrSet('k', 60_000, async () => 'valor'),
      b.getOrSet('k', 60_000, async () => 'valor'),
    ]);

    expect([x, y]).toEqual(['valor', 'valor']);
  });
});
