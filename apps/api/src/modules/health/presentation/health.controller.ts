import { Controller, Get } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { Public } from '../../../shared/decorators/public.decorator';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  // Rota pública de diagnóstico: responde 200 mesmo com o banco fora, porque o
  // ponto dela é justamente dizer *qual* dependência caiu. Nunca inclui a
  // mensagem de erro do Prisma no corpo — ela carrega host/porta/usuário do
  // banco, e isso num endpoint sem autenticação é vazamento de infraestrutura.
  // O motivo real fica nos Runtime Logs.
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get()
  async check() {
    let db: 'up' | 'down' = 'down';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db = 'up';
    } catch {
      db = 'down';
    }

    return {
      status: db === 'up' ? 'ok' : 'degraded',
      db,
      // Só o nome das variáveis obrigatórias que estão ausentes — jamais o valor.
      // Serve para diferenciar "env não configurada na Vercel" de "banco
      // inalcançável", que produzem exatamente o mesmo sintoma no cliente.
      missingEnv: ['DATABASE_URL_SANDBOX', 'DIRECT_URL_SANDBOX', 'JWT_SECRET'].filter(
        (key) => !process.env[key]?.trim(),
      ),
      timestamp: new Date().toISOString(),
    };
  }
}
