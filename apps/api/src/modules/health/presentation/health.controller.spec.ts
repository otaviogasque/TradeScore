import { HealthController } from './health.controller';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('HealthController', () => {
  const ENV_KEYS = ['DATABASE_URL_SANDBOX', 'DIRECT_URL_SANDBOX', 'JWT_SECRET'];
  let originalEnv: Record<string, string | undefined>;

  const makeController = (queryRaw: jest.Mock) =>
    new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService);

  beforeEach(() => {
    originalEnv = {};
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      process.env[key] = 'preenchido';
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it('reporta ok quando o banco responde', async () => {
    const result = await makeController(jest.fn().mockResolvedValue([{ 1: 1 }])).check();

    expect(result.status).toBe('ok');
    expect(result.db).toBe('up');
    expect(result.missingEnv).toEqual([]);
  });

  it('reporta degraded sem lançar quando o banco está fora', async () => {
    const result = await makeController(
      jest.fn().mockRejectedValue(new Error("Can't reach database server at `db.host:5432`")),
    ).check();

    expect(result.status).toBe('degraded');
    expect(result.db).toBe('down');
  });

  // O endpoint é público: a mensagem do Prisma carrega host/porta/usuário do
  // banco e não pode aparecer no corpo em nenhuma hipótese.
  it('nunca vaza detalhes da infraestrutura no corpo da resposta', async () => {
    const result = await makeController(
      jest.fn().mockRejectedValue(new Error("Can't reach database server at `db.host:5432`")),
    ).check();

    expect(JSON.stringify(result)).not.toContain('db.host');
    expect(JSON.stringify(result)).not.toContain('5432');
  });

  it('lista apenas os nomes das envs obrigatórias ausentes, nunca os valores', async () => {
    process.env.DATABASE_URL_SANDBOX = '';
    process.env.JWT_SECRET = 'segredo-real-nao-deve-aparecer';

    const result = await makeController(jest.fn().mockResolvedValue([])).check();

    expect(result.missingEnv).toEqual(['DATABASE_URL_SANDBOX']);
    expect(JSON.stringify(result)).not.toContain('segredo-real-nao-deve-aparecer');
  });

  // Env preenchida só com espaços é o erro de digitação mais comum no painel da
  // Vercel e quebra o boot igual a uma env ausente — tem que ser reportada.
  it('trata env só com espaços em branco como ausente', async () => {
    process.env.DIRECT_URL_SANDBOX = '   ';

    const result = await makeController(jest.fn().mockResolvedValue([])).check();

    expect(result.missingEnv).toEqual(['DIRECT_URL_SANDBOX']);
  });
});
