import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

/**
 * Autentica chamadas do agendador da Vercel, que envia
 * `Authorization: Bearer $CRON_SECRET` quando a variável CRON_SECRET existe no
 * projeto. Rotas de cron não têm usuário logado, então usam este guard no lugar
 * do JWT — combinado com @Public() para o JwtAuthGuard global não interceptar antes.
 *
 * Sem CRON_SECRET configurado a rota é recusada, e não liberada: a alternativa
 * seria um endpoint que dispara sincronização aberto à internet.
 */
@Injectable()
export class CronAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) {
      throw new UnauthorizedException('CRON_SECRET não configurado.');
    }

    const header = context.switchToHttp().getRequest()?.headers?.authorization ?? '';
    const provided = header.startsWith('Bearer ') ? header.slice(7) : '';

    // Comparação em tempo constante: `===` vaza o tamanho do prefixo correto
    // por diferença de tempo, e este segredo protege um endpoint de escrita.
    const a = Buffer.from(provided);
    const b = Buffer.from(secret);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Segredo de cron inválido.');
    }
    return true;
  }
}
