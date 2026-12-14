import { createClient } from '@supabase/supabase-js';
import { TtlCacheService } from '../../../shared/cache/ttl-cache.service';
import { RhUserLookupService } from './rh-user-lookup.service';

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

type Resposta = { data: any; error: { message: string } | null };

/**
 * Supabase falso: cada tabela devolve a próxima resposta da sua fila (ou a
 * última, quando a fila acaba). Conta quantas vezes cada tabela foi lida.
 */
function supabaseFalso(respostas: Record<string, Resposta[]>) {
  const leituras: Record<string, number> = {};
  const proxima = (tabela: string): Resposta => {
    leituras[tabela] = (leituras[tabela] ?? 0) + 1;
    const fila = respostas[tabela];
    return fila[Math.min(leituras[tabela] - 1, fila.length - 1)];
  };
  const client = {
    from: (tabela: string) => {
      const query: any = {
        select: () => query,
        ilike: () => query,
        maybeSingle: () => Promise.resolve(proxima(tabela)),
        then: (ok: any, erro: any) => Promise.resolve(proxima(tabela)).then(ok, erro),
      };
      return query;
    },
  };
  return { client, leituras };
}

const ok = (data: any): Resposta => ({ data, error: null });
const falha: Resposta = { data: null, error: { message: 'fetch failed' } };

const catalogoOk = {
  areas: [ok([{ id: 'a1', nome: 'Financeiro' }])],
  setores: [ok([{ id: 's1', nome: 'Cobranca' }])],
  cargos: [ok([{ id: 'c1', titulo: 'Analista', nivel_hierarquico: 5 }])],
};

const colaborador = {
  email: 'pessoa@empresa.com',
  nome: 'Pessoa',
  status: 'ativo',
  area_id: 'a1',
  setor_id: 's1',
  cargo_id: 'c1',
};

describe('RhUserLookupService — falha do RH não fica no cache', () => {
  const envOriginal = { ...process.env };

  beforeEach(() => {
    process.env.RH_SUPABASE_URL = 'https://rh.exemplo';
    process.env.RH_SUPABASE_KEY = 'chave-de-teste';
  });

  afterEach(() => {
    process.env = { ...envOriginal };
    jest.resetAllMocks();
  });

  it('catálogo que falhou é lido de novo na tentativa seguinte (sincronização volta a funcionar)', async () => {
    const { client, leituras } = supabaseFalso({
      areas: [falha, ...catalogoOk.areas],
      setores: catalogoOk.setores,
      cargos: catalogoOk.cargos,
      colaboradores: [ok([colaborador])],
    });
    (createClient as jest.Mock).mockReturnValue(client);
    const service = new RhUserLookupService(new TtlCacheService());

    expect(await service.listarColaboradores()).toBeNull();

    const segunda = await service.listarColaboradores();
    expect(segunda).toHaveLength(1);
    expect(segunda![0]).toMatchObject({ email: 'pessoa@empresa.com', setor: 'Cobranca' });
    expect(leituras.areas).toBe(2);
  });

  it('catálogo lido com sucesso continua no cache', async () => {
    const { client, leituras } = supabaseFalso({
      ...catalogoOk,
      colaboradores: [ok([colaborador])],
    });
    (createClient as jest.Mock).mockReturnValue(client);
    const service = new RhUserLookupService(new TtlCacheService());

    await service.listarColaboradores();
    await service.listarColaboradores();

    expect(leituras.areas).toBe(1);
    expect(leituras.colaboradores).toBe(2);
  });

  it('login: "indisponível" não fica no cache; a próxima consulta tenta o RH de novo', async () => {
    const { client, leituras } = supabaseFalso({
      ...catalogoOk,
      colaboradores: [falha, ok(colaborador)],
    });
    (createClient as jest.Mock).mockReturnValue(client);
    const service = new RhUserLookupService(new TtlCacheService());

    expect(await service.lookup('pessoa@empresa.com')).toEqual({ found: false, reason: 'unavailable' });

    const segunda = await service.lookup('pessoa@empresa.com');
    expect(segunda.found).toBe(true);
    expect(leituras.colaboradores).toBe(2);
  });

  it('login: "não existe no RH" continua no cache (resposta confirmada, não falha)', async () => {
    const { client, leituras } = supabaseFalso({
      ...catalogoOk,
      colaboradores: [ok(null)],
    });
    (createClient as jest.Mock).mockReturnValue(client);
    const service = new RhUserLookupService(new TtlCacheService());

    await service.lookup('ninguem@empresa.com');
    expect(await service.lookup('ninguem@empresa.com')).toEqual({ found: false, reason: 'not_found' });
    expect(leituras.colaboradores).toBe(1);
  });
});
