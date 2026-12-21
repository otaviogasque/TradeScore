import { NextRequest, NextResponse } from 'next/server';
import { buildContentSecurityPolicy, createNonce } from '@/lib/security/csp';

/**
 * CSP com nonce por requisição (ver src/lib/security/csp.ts). O Next lê o nonce
 * do header `Content-Security-Policy` DA REQUISIÇÃO e o aplica nos próprios
 * scripts; por isso ele vai nos dois lados. As páginas renderizam por requisição
 * (connection() em app/layout.tsx) — página gerada no build sairia sem nonce e
 * nenhum script dela rodaria.
 */
export function proxy(request: NextRequest) {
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
      // Fora: /api (JSON repassado à API), estáticos e favicon.
      source: '/((?!api|_next/static|_next/image|favicon\\.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
