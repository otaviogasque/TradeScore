import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TokenDenylistService } from './token-denylist.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly denylistService: TokenDenylistService) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];
    if (authHeader) {
      const token = authHeader.split(' ')[1];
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
    }
    return super.canActivate(context);
  }
}
