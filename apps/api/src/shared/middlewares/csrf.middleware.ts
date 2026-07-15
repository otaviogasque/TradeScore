import { Injectable, NestMiddleware, ForbiddenException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function getAllowedOrigins(): string[] {
  const fromEnv = process.env.FRONTEND_URL;
  if (fromEnv) return fromEnv.split(',').map((o) => o.trim());
  return [
    'https://trade-score-web.vercel.app',
    'https://trade-score.vercel.app',
    'https://payment.tradestars.com.br',
    'http://localhost:3000',
    'http://localhost:6767',
    'http://localhost:3002',
  ];
}

@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  private readonly allowedOrigins = getAllowedOrigins();

  use(req: Request, _res: Response, next: NextFunction): void {
    // eslint-disable-next-line no-console
    console.log('[CsrfMiddleware/debug]', { method: req.method, path: req.path, originalUrl: req.originalUrl, origin: req.headers['origin'] });

    if (SAFE_METHODS.has(req.method)) return next();

    // CSRF existe para proteger autenticação por cookie de sessão (um site malicioso
    // poderia forjar uma requisição que anda "de carona" no cookie do navegador). As
    // rotas /api/public/* (ex.: checkout público) nunca usam cookie — a autenticação
    // real é o token assinado na própria URL, que um atacante não tem como forjar sem
    // já possuir o link — então a checagem de Origin aqui não protege nada e só cria
    // atrito (ex.: quando o app público é servido atrás de um proxy/rewrite que nem
    // sempre repassa o cabeçalho Origin original).
    if (req.path.startsWith('/api/public/')) return next();

    const origin = req.headers['origin'] as string | undefined;

    // No Origin header on a mutating request — browsers always set it for cross-origin requests.
    // In production we reject; in development we allow (curl, Postman, etc.).
    if (!origin) {
      if (process.env.NODE_ENV === 'production') {
        throw new ForbiddenException('Requisição sem cabeçalho Origin não é permitida');
      }
      return next();
    }

    const allowed = this.allowedOrigins.some((o) => origin === o || origin.startsWith(o));
    if (!allowed) {
      throw new ForbiddenException('Origin não permitida');
    }

    next();
  }
}
