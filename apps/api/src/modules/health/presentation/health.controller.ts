import { Controller, Get, Logger } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { Public } from '../../../shared/decorators/public.decorator';

// Os nomes com sufixo _SANDBOX são os que ESTA branch (dev) lê — o isolamento
// entre dev e produção é feito justamente pelo nome da variável (a branch main
// lê o par sem sufixo). Ver .env.example.
const REQUIRED_ENV = ['DATABASE_URL_SANDBOX', 'DIRECT_URL_SANDBOX', 'JWT_SECRET'];

function isFilled(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

// Valida a FORMA do JSON da service account: tem de parsear e trazer os dois
// campos que o BigQuery exige pra autenticar. Nada do conteúdo é exposto.
function isValidServiceAccountJson(raw: string | undefined): boolean {
  if (!isFilled(raw)) return false;
  try {
    const parsed = JSON.parse(raw as string);
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      isFilled(parsed.client_email) &&
      isFilled(parsed.private_key)
    );
  } catch {
    return false;
  }
}

// O sync financeiro tem três portas independentes, e cada uma falha de um jeito
// diferente: sem CRON_SECRET o CronAuthGuard recusa a chamada ANTES de criar a
// run (some sem deixar rastro em /financial-sync/runs); sem credencial do
// BigQuery a run é criada e falha; sem FINANCIAL_SYNC_ENABLED o @Cron interno
// não agenda nada. Reportar as três aqui evita ter de deduzir qual é pela
// ausência de log — foi assim que a carga ficou 28 dias parada sem ninguém ver.
function financialSyncDiagnostics() {
  const missingEnv: string[] = [];

  if (!isFilled(process.env.CRON_SECRET)) missingEnv.push('CRON_SECRET');

  // Mesma regra do BigQueryService.getClient: o JSON completo OU o trio.
  // Aqui a checagem é de VALIDADE, não só de presença: um placeholder ou um
  // JSON truncado no painel passaria por "configurado" e o diagnóstico mentiria
  // exatamente no erro mais comum de copiar e colar. Só a forma é validada —
  // se a credencial tem permissão no dataset, apenas a chamada real dirá.
  const hasServiceAccountJson = isValidServiceAccountJson(
    process.env.BIGQUERY_SERVICE_ACCOUNT,
  );
  const hasCredentialTrio =
    isFilled(process.env.BIGQUERY_PROJECT_ID) &&
    isFilled(process.env.BIGQUERY_CLIENT_EMAIL) &&
    isFilled(process.env.BIGQUERY_PRIVATE_KEY);
  if (!hasServiceAccountJson && !hasCredentialTrio) {
    missingEnv.push(
      'BIGQUERY_SERVICE_ACCOUNT (ou BIGQUERY_PROJECT_ID + BIGQUERY_CLIENT_EMAIL + BIGQUERY_PRIVATE_KEY)',
    );
  }

  return {
    // O cron da Vercel só passa do guard com esta configurada.
    cronAuthConfigured: isFilled(process.env.CRON_SECRET),
    bigQueryConfigured: hasServiceAccountJson || hasCredentialTrio,
    scheduleEnabled: process.env.FINANCIAL_SYNC_ENABLED === 'true',
    missingEnv,
  };
}

// Host/porta/usuário e o *tamanho* da senha — nunca a senha. Serve para
// comparar o que a Vercel injeta em runtime com o que se espera, sem que o
// segredo saia do painel.
function redactTarget(varName: string): string {
  const raw = process.env[varName];
  if (!raw) return `${varName}=<ausente>`;
  try {
    const url = new URL(raw);
    return `${varName} -> host=${url.hostname} port=${url.port} user=${url.username} db=${url.pathname} passwordLength=${url.password.length}`;
  } catch {
    return `${varName}=<não é uma URL parseável>`;
  }
}

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  // Rota pública de diagnóstico: responde 200 mesmo com o banco fora, porque o
  // ponto dela é justamente dizer *qual* dependência caiu.
  //
  // Por padrão o corpo NÃO traz a mensagem de erro do Prisma: ela carrega
  // host/porta/usuário do banco, e isso num endpoint sem autenticação é
  // vazamento de infraestrutura — o motivo real vai só para os Runtime Logs.
  // Sob EXPOSE_BOOT_ERROR=true (a mesma flag opt-in que o boot em main.ts usa)
  // o corpo passa a incluir o erro e o alvo redigido, para diagnosticar quando
  // não há acesso aos logs. É um modo temporário: desligar depois de resolver.
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get()
  async check() {
    let db: 'up' | 'down' = 'down';
    let dbError: string | undefined;

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db = 'up';
    } catch (err) {
      db = 'down';
      dbError = (err as Error)?.message;
      this.logger.error(
        `[HEALTH] Banco inalcançável: ${dbError} | ${redactTarget('DATABASE_URL_SANDBOX')}`,
      );
    }

    const verbose = process.env.EXPOSE_BOOT_ERROR === 'true';

    return {
      status: db === 'up' ? 'ok' : 'degraded',
      db,
      // Só o nome das variáveis obrigatórias que estão ausentes — jamais o valor.
      // Serve para diferenciar "env não configurada na Vercel" de "banco
      // inalcançável", que produzem exatamente o mesmo sintoma no cliente.
      missingEnv: REQUIRED_ENV.filter((key) => !isFilled(process.env[key])),
      // Integrações NÃO entram no `status` geral: o app funciona sem o sync
      // financeiro (a carga fica velha, mas nada quebra), e um health degradado
      // por isso confundiria o diagnóstico do que é realmente indisponível.
      // Só nomes de variável, nunca valor — mesma regra do missingEnv.
      financialSync: financialSyncDiagnostics(),
      timestamp: new Date().toISOString(),
      ...(verbose && dbError
        ? {
            // Truncado: a mensagem do Prisma pode vir com schema inteiro anexado.
            dbError: dbError.slice(0, 500),
            dbTarget: redactTarget('DATABASE_URL_SANDBOX'),
          }
        : {}),
    };
  }
}
