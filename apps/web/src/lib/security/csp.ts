/**
 * Content-Security-Policy do front, montada por requisição com um nonce novo.
 *
 * VULN-003 (28/09/2026) apontou três problemas na política anterior, que era
 * estática (next.config.ts):
 *
 * - `script-src 'unsafe-inline'`: qualquer <script> injetado rodava, o que anula
 *   a CSP como defesa contra XSS. Agora só roda script com o nonce da requisição
 *   (o Next o aplica sozinho nos scripts dele — ver proxy.ts), e `'strict-dynamic'`
 *   estende a confiança aos scripts que ESSES carregam. É o que mantém o login
 *   funcionando: o Firebase injeta os scripts do Google em tempo de execução.
 * - `connect-src` com `http://localhost:3001` e o domínio da API: nenhum dos dois
 *   é chamado pelo navegador. Toda chamada à API vai para `/api` no próprio
 *   domínio e o Next a repassa pelo servidor (rewrite em next.config.ts) — então
 *   `'self'` cobre, e a política deixa de anunciar onde fica o backend.
 * - HSTS divergente entre front e API — tratado em next.config.ts e main.ts.
 *
 * `style-src` mantém `'unsafe-inline'`, de propósito. Nonce não se aplica a
 * atributo `style="..."`, que o React gera para todo `style={{...}}` (há em vários
 * componentes) e que bibliotecas como o sonner injetam em tempo de execução.
 * Tirar quebraria a interface; e CSS injetado não executa código — o vetor de XSS
 * que importa é o script, que está fechado.
 */

// Hosts de que o login com Firebase depende. Com 'strict-dynamic' os navegadores
// modernos ignoram hosts em script-src; ficam para os antigos, que ignoram o
// 'strict-dynamic' e caem na lista.
const FIREBASE_SCRIPTS = 'https://apis.google.com https://accounts.google.com https://*.firebaseapp.com https://www.gstatic.com';

const CONNECT = [
  "'self'",
  // Firebase Auth (login SAML via popup)
  'https://*.googleapis.com',
  'https://apis.google.com',
  'https://accounts.google.com',
  'https://*.firebaseio.com',
  'wss://*.firebaseio.com',
  'https://identitytoolkit.googleapis.com',
  'https://securetoken.googleapis.com',
  // Endereço por CEP / geocodificação no cadastro de cliente
  'https://viacep.com.br',
  'https://nominatim.openstreetmap.org',
  'https://api.zippopotam.us',
  // Cotação de moeda das cobranças PayPal (useFxRates)
  'https://open.er-api.com',
].join(' ');

export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // 'unsafe-eval' só em dev: o React o usa para reconstruir stacks de erro.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${FIREBASE_SCRIPTS}${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    `connect-src ${CONNECT}`,
    'frame-src https://*.firebaseapp.com https://accounts.google.com https://*.google.com',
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
