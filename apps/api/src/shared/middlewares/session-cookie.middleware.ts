import { Injectable, NestMiddleware } from '@nestjs/common';
import { FirebaseAdminService } from '../../modules/auth/infra/firebase-admin.service';
import { PrismaService } from '../../infra/prisma/prisma.service';

// Executa antes dos guards. Se o request carregar um session cookie válido (e
// não houver Authorization header com JWT), valida o cookie com Firebase Admin,
// busca o usuário no banco e popula req.user + req.sessionUser = true.
// O JwtAuthGuard então verifica req.sessionUser e bypassa a validação JWT.
@Injectable()
export class SessionCookieMiddleware implements NestMiddleware {
  constructor(
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly prisma: PrismaService,
  ) {}

  async use(req: any, _res: any, next: () => void) {
    // Firebase session cookie tem prioridade quando presente.
    // Se ausente, o JwtAuthGuard trata o JWT (Bearer ou cookie access_token).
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
      // Cookie inválido ou expirado — segue sem usuário; o guard vai rejeitar se a rota for protegida
    }

    next();
  }
}
