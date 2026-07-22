import { Injectable, NestMiddleware, ForbiddenException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function getAllowedOrigins(): string[] {
  const fromEnv = process.env.FRONTEND_URL_SANDBOX;
  if (fromEnv) return fromEnv.split(',').map((o) => o.trim());
  return [
    'https://trade-score-web.vercel.app',
    'https://trade-score.vercel.app',
    'https://trade-score-web-git-dev-di05-9695s-projects.vercel.app',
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
    if (SAFE_METHODS.has(req.method)) return next();

    // CSRF existe para proteger autenticação por cookie de sessão (um site malicioso
    // poderia forjar uma requisição que anda "de carona" no cookie do navegador). As
    // rotas /api/public/* (ex.: checkout público) nunca usam cookie — a autenticação
    // real é o token assinado na própria URL, que um atacante não tem como forjar sem
    // já possuir o link — então a checagem de Origin aqui não protege nada e só cria
    // atrito (ex.: quando o app público é servido atrás de um proxy/rewrite que nem
    // sempre repassa o cabeçalho Origin original).
    //
    // Usa req.originalUrl, não req.path: este middleware é montado com forRoutes('*')
    // sob um setGlobalPrefix('api'), e nesse caso o Express monta o wildcard de um
    // jeito que zera req.path/req.url (sempre '/') — só req.originalUrl preserva o
    // caminho real da requisição (confirmado via log em produção).
    if (req.originalUrl.startsWith('/api/public/')) return next();

    const origin = req.headers['origin'] as string | undefined;

    // No Origin header on a mutating request — browsers always set it for cross-origin requests.
    // In production we reject; in development we allow (curl, Postman, etc.).
    if (!origin) {
      if (process.env.NODE_ENV === 'production') {
        throw new ForbiddenException('Requisição sem cabeçalho Origin não é permitida');
      }
      return next();
    }

    // Comparação exata — nunca startsWith: "https://trade-score-web.vercel.app.attacker.com"
    // começa com a origem legítima e passaria numa checagem de prefixo.
    const allowed = this.allowedOrigins.some((o) => origin === o);
    if (!allowed) {
      throw new ForbiddenException('Origin não permitida');
    }

    next();
  }
}
