/**
 * De onde veio a requisição — para a trilha de auditoria, não para autorizar.
 *
 * Nada aqui decide acesso, de propósito: IP e User-Agent são controlados por quem
 * faz a requisição (o header pode ser escrito à mão) e mudam por motivos legítimos
 * (rede do celular, atualização do navegador). Servem como evidência — "esta
 * sessão agiu deste navegador, deste IP" — e como evidência valem, porque
 * divergência entre registros da mesma sessão é exatamente o sinal de token
 * copiado (VULN-005).
 */

const LIMITE_USER_AGENT = 300;

export function clientIp(req: { headers?: Record<string, unknown>; ip?: string }): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  const primeiro = typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined;
  return primeiro || req.ip || 'unknown';
}

export function clientUserAgent(req: { headers?: Record<string, unknown> }): string | undefined {
  const ua = req.headers?.['user-agent'];
  if (typeof ua !== 'string') return undefined;
  const limpo = ua.trim();
  return limpo ? limpo.slice(0, LIMITE_USER_AGENT) : undefined;
}
