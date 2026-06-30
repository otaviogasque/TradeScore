import { Injectable, NestMiddleware } from '@nestjs/common';
import { FirebaseAdminService } from '../../modules/auth/infra/firebase-admin.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

// Executa antes dos guards. Valida o cookie 'session' (Firebase session cookie) via
// Firebase Admin SDK, busca o usuário no banco e popula req.user + req.sessionUser = true.
// O JwtAuthGuard verifica req.sessionUser e bypassa a validação JWT.
@Injectable()
export class SessionCookieMiddleware implements NestMiddleware {
  constructor(
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly prisma: PrismaService,
  ) {}

  async use(req: any, _res: any, next: () => void) {
    const sessionCookie: string | undefined = req.cookies?.session;
    if (!sessionCookie) return next();

    try {
      const decoded = await this.firebaseAdmin.verifySessionCookie(sessionCookie);
      if (!decoded?.email) return next();

      const user = await this.prisma.user.findUnique({
        where: { email: decoded.email },
        select: { id: true, email: true, name: true, role: true, status: true },
      });

      if (user?.status === 'ACTIVE') {
        req.user = { id: user.id, email: user.email, role: user.role };
        req.sessionUser = true;
      }
    } catch {
      // Cookie inválido ou expirado — segue sem usuário; o guard rejeita se a rota for protegida
    }

    next();
  }
}
