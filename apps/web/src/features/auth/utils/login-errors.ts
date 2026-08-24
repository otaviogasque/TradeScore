/**
 * Traduz a falha de login para uma frase que diz o que fazer.
 *
 * Antes a tela exibia a mensagem crua do provedor de autenticação — o operador via
 * "Firebase: Error (auth/network-request-failed)." em plena tela de login em
 * português: idioma errado, nome de fornecedor que não lhe diz nada, e nenhuma
 * indicação de ação. A frase em português existia no componente, mas só era usada
 * quando o erro vinha sem mensagem, o que praticamente nunca acontece — ou seja,
 * era código morto.
 *
 * Os erros vindos do NOSSO backend (ex.: "Usuário inativo ou não encontrado") já
 * chegam em português e são exibidos como estão.
 */

/** Falhas em que o usuário desistiu por conta própria — não são erro, não avisa. */
export const CODIGOS_SILENCIOSOS = [
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
];

const POR_CODIGO: Record<string, string> = {
  'auth/network-request-failed':
    'Sem conexão com o serviço de acesso. Verifique sua internet e tente novamente.',
  'auth/popup-blocked':
    'O navegador bloqueou a janela de acesso. Libere as janelas pop-up para este endereço e tente novamente.',
  'auth/unauthorized-domain':
    'Este endereço não está autorizado a fazer login. Abra chamado com o time de TI.',
  'auth/user-disabled':
    'Esta conta está desativada. Peça a um administrador para reativá-la em Usuários.',
  'auth/operation-not-allowed':
    'O acesso corporativo não está habilitado neste ambiente. Abra chamado com o time de TI.',
  'auth/invalid-provider-id':
    'O acesso corporativo está mal configurado neste ambiente. Abra chamado com o time de TI.',
  'auth/too-many-requests':
    'Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar de novo.',
  'auth/internal-error':
    'O serviço de acesso falhou. Tente novamente; se persistir, abra chamado com o time de TI.',
  'auth/timeout':
    'O serviço de acesso demorou demais para responder. Tente novamente.',
  'auth/account-exists-with-different-credential':
    'Este e-mail já está ligado a outra forma de acesso. Abra chamado com o time de TI.',
};

const GENERICA = 'Não foi possível entrar. Tente novamente; se persistir, abra chamado com o time de TI.';

export function traduzirErroDeLogin(err: unknown): string | null {
  const e = err as { code?: string; message?: string } | null | undefined;
  const codigo = e?.code ?? '';

  if (CODIGOS_SILENCIOSOS.includes(codigo)) return null;
  if (POR_CODIGO[codigo]) return POR_CODIGO[codigo];

  // Erro do nosso backend: já vem em português pelo interceptor do axios. O teste é
  // não ter código do provedor e não parecer mensagem técnica dele.
  const msg = (e?.message ?? '').trim();
  if (msg && !codigo.startsWith('auth/') && !/^Firebase:/i.test(msg)) return msg;

  return GENERICA;
}
