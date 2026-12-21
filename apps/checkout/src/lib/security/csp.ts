/**
 * Content-Security-Policy do checkout público, montada por requisição com um
 * nonce novo (ver proxy.ts). Mesmo desenho do front (apps/web/src/lib/security/csp.ts).
 *
 * Até a auditoria de segurança de 21/12/2026 a política era estática em
 * next.config.ts, com dois problemas — e esta é a página que recebe dado de
 * cartão:
 *
 * - `script-src 'unsafe-inline'`: qualquer <script> injetado rodava, o que anula
 *   a CSP como defesa contra XSS. Agora só roda script com o nonce da requisição
 *   (o Next o aplica nos scripts dele) e os que esses carregarem ('strict-dynamic').
 * - `connect-src` com `http://localhost:3001` e o domínio da API, também em
 *   produção. O navegador nunca chama nenhum dos dois: toda chamada vai para
 *   `/api` no próprio domínio e o rewrite do Next repassa (src/lib/api.ts) —
 *   `'self'` cobre.
 *
 * O checkout não carrega script de terceiro nenhum: PayPal e Asaas são
 * redirecionamentos de página inteira, não SDK embutido. Se um dia entrar um SDK
 * de pagamento, o host dele precisa entrar aqui (script-src/connect-src/frame-src).
 *
 * `style-src` mantém `'unsafe-inline'` pelo mesmo motivo do front: nonce não se
 * aplica a atributo `style="..."`, que o React gera, e CSS não executa código.
 */
export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // 'unsafe-eval' só em dev: o React o usa para reconstruir stacks de erro.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function createNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}
