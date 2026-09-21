import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    // O $connect() aqui é só um warm-up: o Prisma abre a conexão sob demanda na
    // primeira query de qualquer forma. Deixar a exceção subir aborta o
    // app.init() e faz TODO /api/* responder 503 "falha na inicialização" —
    // inclusive rotas que nem tocam o banco — sem nenhuma pista do motivo real
    // para quem está no navegador. Logar e seguir mantém a aplicação de pé e faz
    // a falha de banco aparecer na rota que de fato depende dela (500 genérico
    // pro cliente, stack completo nos Runtime Logs). Use GET /api/health para
    // checar a conectividade sem depender dos logs.
    try {
      await this.$connect();
    } catch (err) {
      this.logger.error(
        `[BOOT] Falha ao conectar no banco (segue em modo lazy): ${(err as Error)?.message}`,
        (err as Error)?.stack,
      );
    }
  }
}
