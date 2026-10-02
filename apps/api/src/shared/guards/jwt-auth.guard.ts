import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

// A revogação de sessão (logout) é checada no JwtStrategy, contra o banco — ver
// modules/auth/domain/session.ts. Havia aqui uma denylist em memória, removida em
// 02/10/2026 (VULN-001): em serverless cada instância tinha a sua, e um token
// revogado numa instância seguia aceito nas outras.
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // Havia aqui um atalho: o SessionCookieMiddleware validava o cookie `session`
    // do Firebase e marcava req.sessionUser, e o guard deixava passar sem JWT —
    // sem a checagem de sessão nem o `sid` da auditoria. Nada emite esse cookie
    // desde 30/06/2026; removido em 02/10/2026 (VULN-005).
    return super.canActivate(context);
  }
}
