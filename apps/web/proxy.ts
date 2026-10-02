import { NextRequest, NextResponse } from 'next/server';
import { buildContentSecurityPolicy, createNonce } from '@/lib/security/csp';

const PUBLIC_PATHS = ['/login'];

/**
 * Duas tarefas, nas páginas (nunca em /api — ver o matcher):
 *
 * 1. CSP com nonce por requisição (VULN-003, ver lib/security/csp.ts). O Next lê
 *    o nonce do header `Content-Security-Policy` DA REQUISIÇÃO e o aplica nos
 *    próprios scripts; por isso ele vai nos dois lados.
 * 2. Mandar para /login quem não tem sessão.
 *
 * "Tem sessão" = access_token OU refresh_token. Desde VULN-001 o access token
 * dura 30 min e o cookie dele some junto; olhar só para ele mandava ao login quem
 * ficou meia hora parado com a sessão de 7 dias ainda válida. Com o refresh, a
 * página abre e a primeira chamada à API renova sozinha (lib/api/client.ts). Isto
 * não autentica nada — quem decide é a API; aqui só se evita mostrar a casca de
 * uma tela para quem certamente não entra.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const temSessao = request.cookies.has('access_token') || request.cookies.has('refresh_token');
  if (!isPublic && !temSessao) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const nonce = createNonce();
  const csp = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === 'development');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Fora: /api (a API responde 401 e o front renova a sessão — redirecionar
      // para /login aqui devolvia HTML a uma chamada que esperava JSON e o
      // interceptor de renovação nunca disparava), estáticos e favicon.
      source: '/((?!api|_next/static|_next/image|favicon\\.ico|public).*)',
      // Prefetch do next/link não renderiza página; não precisa de nonce.
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
