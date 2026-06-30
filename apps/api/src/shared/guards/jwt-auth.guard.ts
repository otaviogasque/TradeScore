import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { TokenDenylistService } from './token-denylist.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly denylistService: TokenDenylistService,
    private readonly reflector: Reflector,
  ) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();

    // SessionCookieMiddleware já validou o cookie e populou req.user.
    // Não precisa de JWT Bearer nesse caso.
    if (request.sessionUser) return true;

    // Verifica denylist independente de onde o token veio (header ou cookie)
    const bearerToken = request.headers['authorization']?.split(' ')[1];
    const cookieToken = request.cookies?.access_token;
    const token = bearerToken ?? cookieToken;
    if (token) {
      try {
        const payload = JSON.parse(
          Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
        );
        const tokenId = payload.jti ?? `${payload.sub}:${payload.iat}`;
        if (this.denylistService.has(tokenId)) {
          throw new UnauthorizedException('Token revogado');
        }
      } catch (e) {
        if (e instanceof UnauthorizedException) throw e;
      }
    }

    return super.canActivate(context);
  }
}
