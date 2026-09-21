import { Controller, Get, Logger } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { Public } from '../../../shared/decorators/public.decorator';

// Os nomes com sufixo _SANDBOX são os que ESTA branch (dev) lê — o isolamento
// entre dev e produção é feito justamente pelo nome da variável (a branch main
// lê o par sem sufixo). Ver .env.example.
const REQUIRED_ENV = ['DATABASE_URL_SANDBOX', 'DIRECT_URL_SANDBOX', 'JWT_SECRET'];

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
      missingEnv: REQUIRED_ENV.filter((key) => !process.env[key]?.trim()),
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
