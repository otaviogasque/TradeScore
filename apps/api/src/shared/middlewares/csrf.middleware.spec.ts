import { ForbiddenException } from '@nestjs/common';
import { CsrfMiddleware } from './csrf.middleware';

describe('CsrfMiddleware', () => {
  let middleware: CsrfMiddleware;
  let next: jest.Mock;

  beforeEach(() => {
    process.env.FRONTEND_URL_SANDBOX = 'http://localhost:3000,http://localhost:3002';
    middleware = new CsrfMiddleware();
    next = jest.fn();
  });

  afterEach(() => {
    delete process.env.FRONTEND_URL_SANDBOX;
  });

  function makeRequest(overrides: Partial<{ method: string; path: string; origin: string }>) {
    const originalUrl = overrides.path ?? '/api/negotiations';
    return {
      method: overrides.method ?? 'POST',
      // O middleware real usa req.originalUrl (req.path fica sempre '/' com o wildcard
      // forRoutes('*') sob setGlobalPrefix — ver comentário em csrf.middleware.ts).
      path: '/',
      originalUrl,
      headers: overrides.origin ? { origin: overrides.origin } : {},
    } as any;
  }

  it('deixa passar métodos seguros (GET/HEAD/OPTIONS) sem checar origem', () => {
    middleware.use(makeRequest({ method: 'GET', origin: 'https://qualquer-coisa.com' }), {} as any, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('permite requisições mutáveis com origem na lista permitida', () => {
    middleware.use(makeRequest({ origin: 'http://localhost:3002' }), {} as any, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('rejeita requisições mutáveis com origem fora da lista', () => {
    expect(() => middleware.use(makeRequest({ origin: 'https://malicioso.com' }), {} as any, next))
      .toThrow(ForbiddenException);
  });

  it('rejeita uma origem que apenas começa com uma origem permitida (bypass de prefixo)', () => {
    // "http://localhost:3002.attacker.com" começa com "http://localhost:3002" —
    // startsWith() aceitaria isso indevidamente; só igualdade exata é segura.
    expect(() => middleware.use(makeRequest({ origin: 'http://localhost:3002.attacker.com' }), {} as any, next))
      .toThrow(ForbiddenException);
  });

  it('rotas /api/public/* pulam a checagem de origem, mesmo sem estar na lista permitida', () => {
    middleware.use(
      makeRequest({ path: '/api/public/checkout/neg-1/cielo/card', origin: 'http://localhost:3002' }),
      {} as any,
      next,
    );
    expect(next).toHaveBeenCalledWith();
  });

  it('rotas /api/public/* pulam a checagem mesmo com uma origem qualquer não cadastrada', () => {
    middleware.use(
      makeRequest({ path: '/api/public/checkout/neg-1/cielo/card', origin: 'https://origem-desconhecida.com' }),
      {} as any,
      next,
    );
    expect(next).toHaveBeenCalledWith();
  });
});
