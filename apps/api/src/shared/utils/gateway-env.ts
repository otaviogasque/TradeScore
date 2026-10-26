/**
 * Credenciais de gateway: produção primeiro, sandbox como reserva.
 *
 * Desde 22/07/2026 (d62d329) o código lia SÓ os nomes com sufixo `_SANDBOX` —
 * pensado para a branch dev, mas foi junto nos merges para a main, e a produção
 * passou a gerar links no ambiente de testes dos gateways. Agora cada gateway
 * usa os nomes SEM sufixo (produção) quando estão todos preenchidos no ambiente;
 * se faltar qualquer um, usa o conjunto `_SANDBOX` inteiro.
 *
 * Por GRUPO, e não variável a variável: misturar chave de produção com URL de
 * sandbox (ou o inverso) não funciona e falha de um jeito difícil de entender.
 * Ou o gateway está todo em produção, ou todo em teste.
 *
 * Cuidado na Vercel: os nomes sem sufixo devem existir só no ambiente
 * Production. Se estiverem em "All Environments", o preview da dev passa a
 * cobrar de verdade.
 */
export const GATEWAY_ENV_GROUPS = {
  asaas: ['ASAAS_API_KEY', 'ASAAS_BASE_URL', 'ASAAS_WEBHOOK_TOKEN'],
  cielo: ['CIELO_MERCHANT_ID', 'CIELO_MERCHANT_KEY', 'CIELO_BASE_URL'],
  paypal: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_BASE_URL', 'PAYPAL_WEBHOOK_ID'],
  checkout: ['CHECKOUT_LINK_SECRET', 'CHECKOUT_PUBLIC_URL'],
} as const;

export type GatewayGroup = keyof typeof GATEWAY_ENV_GROUPS;
type GroupVar<G extends GatewayGroup> = (typeof GATEWAY_ENV_GROUPS)[G][number];

const filled = (v: string | undefined) => typeof v === 'string' && v.trim().length > 0;

/** 'producao' quando todas as variáveis sem sufixo do grupo estão preenchidas. */
export function gatewayMode(group: GatewayGroup, env: NodeJS.ProcessEnv = process.env): 'producao' | 'sandbox' {
  return GATEWAY_ENV_GROUPS[group].every((name) => filled(env[name])) ? 'producao' : 'sandbox';
}

/** Valor da variável no modo do grupo (sem sufixo em produção, `_SANDBOX` senão). */
export function gatewayEnv<G extends GatewayGroup>(
  group: G,
  name: GroupVar<G>,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const value = gatewayMode(group, env) === 'producao' ? env[name] : env[`${name}_SANDBOX`];
  return filled(value) ? value!.trim() : undefined;
}

/** Nome da variável que o grupo está lendo agora — para mensagens de erro. */
export function gatewayEnvName<G extends GatewayGroup>(group: G, name: GroupVar<G>, env: NodeJS.ProcessEnv = process.env): string {
  return gatewayMode(group, env) === 'producao' ? name : `${name}_SANDBOX`;
}
