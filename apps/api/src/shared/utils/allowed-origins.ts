/**
 * Origens que podem chamar a API com credenciais — usadas pelo CORS (main.ts) e
 * pela checagem de Origin do CsrfMiddleware. Uma lista só, para as duas não
 * divergirem: até 02/10/2026 eram duas cópias iguais desta função.
 *
 * VULN-002 (28/09/2026): a API de produção refletia `http://localhost:3000` com
 * `Access-Control-Allow-Credentials: true`. A origem vinha da própria config —
 * `.env.example` sugere a lista com localhost, e a lista padrão abaixo também o
 * incluía. Qualquer página servida em localhost:3000 na máquina de um operador
 * (servidor de dev, ferramenta comprometida, pacote npm malicioso) lia respostas
 * autenticadas da produção com o cookie dele.
 *
 * Por isso, no deploy de PRODUÇÃO a lista é filtrada no código, independente do
 * que a variável disser: só HTTPS, e nunca um host da própria máquina. Corrigir
 * só a variável na Vercel deixaria a proteção a uma edição de distância de voltar.
 *
 * "Produção" é `VERCEL_ENV === 'production'`, e não `NODE_ENV`: na Vercel o
 * preview (branch dev) também roda com NODE_ENV=production, e lá localhost
 * continua permitido para quem desenvolve contra o ambiente de homologação.
 */

const ORIGENS_PADRAO = [
  'https://trade-score-web.vercel.app',
  'https://trade-score.vercel.app',
  'https://trade-score-web-git-dev-di05-9695s-projects.vercel.app',
  'https://payment.tradestars.com.br',
  'http://localhost:3000',
  'http://localhost:6767',
  'http://localhost:3002',
];

const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);

export function isProductionDeployment(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL_ENV === 'production';
}

/** Origem aceitável em produção: HTTPS e fora da máquina local. */
function servePraProducao(origem: string): boolean {
  let url: URL;
  try {
    url = new URL(origem);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return !HOSTS_LOCAIS.has(host) && !host.endsWith('.localhost');
}

function configuredOrigins(env: NodeJS.ProcessEnv): string[] {
  return env.FRONTEND_URL_SANDBOX
    ? env.FRONTEND_URL_SANDBOX.split(',').map((o) => o.trim()).filter(Boolean)
    : ORIGENS_PADRAO;
}

export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const configuradas = configuredOrigins(env);

  if (!isProductionDeployment(env)) return configuradas;
  return configuradas.filter(servePraProducao);
}

/** Origens que a config pedia e o filtro de produção removeu — para o log de boot. */
export function getDiscardedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const aceitas = new Set(getAllowedOrigins(env));
  const configuradas = configuredOrigins(env);
  return configuradas.filter((o) => !aceitas.has(o));
}
