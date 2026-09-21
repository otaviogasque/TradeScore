import { HealthController } from './health.controller';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('HealthController', () => {
  const ENV_KEYS = [
    'DATABASE_URL_SANDBOX',
    'DIRECT_URL_SANDBOX',
    'JWT_SECRET',
    'CRON_SECRET',
    'BIGQUERY_SERVICE_ACCOUNT',
    'BIGQUERY_PROJECT_ID',
    'BIGQUERY_CLIENT_EMAIL',
    'BIGQUERY_PRIVATE_KEY',
    'FINANCIAL_SYNC_ENABLED',
  ];
  let originalEnv: Record<string, string | undefined>;

  const makeController = (queryRaw: jest.Mock) =>
    new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService);

  beforeEach(() => {
    delete process.env.EXPOSE_BOOT_ERROR;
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

  describe('modo verbose (EXPOSE_BOOT_ERROR=true)', () => {
    const DB_ERROR = "Can't reach database server at `db.host:5432`";

    afterEach(() => {
      delete process.env.EXPOSE_BOOT_ERROR;
    });

    it('inclui o erro do banco e o alvo redigido quando a flag está ligada', async () => {
      process.env.EXPOSE_BOOT_ERROR = 'true';
      process.env.DATABASE_URL_SANDBOX =
        'postgresql://usuario:senhasupersecreta@db.host:6543/postgres';

      const result = (await makeController(
        jest.fn().mockRejectedValue(new Error(DB_ERROR)),
      ).check()) as unknown as Record<string, string>;

      expect(result.dbError).toBe(DB_ERROR);
      expect(result.dbTarget).toContain('host=db.host');
      expect(result.dbTarget).toContain('passwordLength=17');
    });

    // O ponto da redação: mesmo no modo verbose a senha não pode aparecer.
    it('nunca expõe a senha, mesmo no modo verbose', async () => {
      process.env.EXPOSE_BOOT_ERROR = 'true';
      process.env.DATABASE_URL_SANDBOX =
        'postgresql://usuario:senhasupersecreta@db.host:6543/postgres';

      const result = await makeController(
        jest.fn().mockRejectedValue(new Error(DB_ERROR)),
      ).check();

      expect(JSON.stringify(result)).not.toContain('senhasupersecreta');
    });

    it('omite os campos verbose com a flag desligada', async () => {
      const result = await makeController(
        jest.fn().mockRejectedValue(new Error(DB_ERROR)),
      ).check();

      expect(result).not.toHaveProperty('dbError');
      expect(result).not.toHaveProperty('dbTarget');
    });

    it('omite os campos verbose quando o banco está de pé', async () => {
      process.env.EXPOSE_BOOT_ERROR = 'true';

      const result = await makeController(jest.fn().mockResolvedValue([])).check();

      expect(result).not.toHaveProperty('dbError');
    });
  });



  // O sync financeiro ficou 28 dias parado sem nenhum sinal: o cron era
  // recusado pelo guard antes de criar a run, então /financial-sync/runs não
  // registrava nem a falha. Estes casos travam o diagnóstico das três portas.
  describe('diagnóstico do sync financeiro', () => {
    // O beforeEach do arquivo preenche TODA a ENV_KEYS pra simular ambiente
    // configurado; aqui o ponto é justamente a ausência, então zera as do sync.
    const SYNC_KEYS = [
      'CRON_SECRET',
      'BIGQUERY_SERVICE_ACCOUNT',
      'BIGQUERY_PROJECT_ID',
      'BIGQUERY_CLIENT_EMAIL',
      'BIGQUERY_PRIVATE_KEY',
      'FINANCIAL_SYNC_ENABLED',
    ];

    beforeEach(() => {
      for (const key of SYNC_KEYS) delete process.env[key];
    });

    it('aponta as duas variáveis quando nada está configurado', async () => {
      const result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;

      expect(result.financialSync.cronAuthConfigured).toBe(false);
      expect(result.financialSync.bigQueryConfigured).toBe(false);
      expect(result.financialSync.scheduleEnabled).toBe(false);
      expect(result.financialSync.missingEnv).toHaveLength(2);
      expect(result.financialSync.missingEnv[0]).toBe('CRON_SECRET');
    });

    it('aceita o JSON completo da service account', async () => {
      process.env.CRON_SECRET = 'segredo';
      process.env.BIGQUERY_SERVICE_ACCOUNT = JSON.stringify({
        type: 'service_account',
        client_email: 'sa@projeto.iam.gserviceaccount.com',
        private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
      });

      const result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;

      expect(result.financialSync.bigQueryConfigured).toBe(true);
      expect(result.financialSync.missingEnv).toEqual([]);
    });

    // Mesma regra do BigQueryService.getClient: o trio substitui o JSON.

    // O erro mais provável do processo manual: colar o placeholder, um valor
    // truncado, ou o JSON sem o private_key. Presença não é configuração.
    it.each([
      ['placeholder', '<cole-aqui-o-json-da-service-account>'],
      ['JSON truncado', '{"type":"service_account","client_email":"sa@x.iam'],
      ['JSON sem private_key', '{"type":"service_account","client_email":"sa@x.iam.gserviceaccount.com"}'],
      ['JSON sem client_email', '{"type":"service_account","private_key":"-----BEGIN"}'],
      ['texto solto', 'service-account.json'],
    ])('não aceita %s como credencial do BigQuery', async (_caso, valor) => {
      process.env.CRON_SECRET = 'segredo';
      process.env.BIGQUERY_SERVICE_ACCOUNT = valor;

      const result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;

      expect(result.financialSync.bigQueryConfigured).toBe(false);
      expect(result.financialSync.missingEnv).toHaveLength(1);
    });

    it('aceita o trio de credenciais em vez do JSON', async () => {
      process.env.CRON_SECRET = 'segredo';
      process.env.BIGQUERY_PROJECT_ID = 'projeto';
      process.env.BIGQUERY_CLIENT_EMAIL = 'sa@projeto.iam.gserviceaccount.com';
      process.env.BIGQUERY_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----';

      const result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;

      expect(result.financialSync.bigQueryConfigured).toBe(true);
      expect(result.financialSync.missingEnv).toEqual([]);
    });

    it('não considera configurado com o trio incompleto', async () => {
      process.env.BIGQUERY_PROJECT_ID = 'projeto';
      process.env.BIGQUERY_CLIENT_EMAIL = 'sa@projeto.iam.gserviceaccount.com';

      const result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;

      expect(result.financialSync.bigQueryConfigured).toBe(false);
    });

    it('scheduleEnabled só é true com a string exata "true"', async () => {
      process.env.FINANCIAL_SYNC_ENABLED = 'TRUE';
      let result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;
      expect(result.financialSync.scheduleEnabled).toBe(false);

      process.env.FINANCIAL_SYNC_ENABLED = 'true';
      result = (await makeController(jest.fn().mockResolvedValue([])).check()) as any;
      expect(result.financialSync.scheduleEnabled).toBe(true);
    });

    // Integração fora não é indisponibilidade da aplicação.
    it('não degrada o status geral por causa do sync', async () => {
      const result = await makeController(jest.fn().mockResolvedValue([])).check();

      expect(result.status).toBe('ok');
    });

    it('nunca expõe o valor dos segredos do sync', async () => {
      process.env.CRON_SECRET = 'segredo-do-cron-nao-pode-aparecer';
      process.env.BIGQUERY_SERVICE_ACCOUNT = '{"private_key":"chave-secreta-nao-pode-aparecer"}';

      const result = await makeController(jest.fn().mockResolvedValue([])).check();
      const body = JSON.stringify(result);

      expect(body).not.toContain('segredo-do-cron-nao-pode-aparecer');
      expect(body).not.toContain('chave-secreta-nao-pode-aparecer');
    });
  });
});
