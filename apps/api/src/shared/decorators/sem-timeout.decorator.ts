import { SetMetadata } from '@nestjs/common';

export const SEM_TIMEOUT_KEY = 'semTimeout';

/**
 * Isenta a rota do corte de REQUEST_TIMEOUT_MS do TimeoutInterceptor.
 *
 * Só para rotas que fazem trabalho longo DE PROPÓSITO — os crons de
 * sincronização. Medido em 25/09/2026: o sync de inadimplentes leva ~110 s, o
 * interceptor cortava em 30 s e respondia 408, e a Vercel congelava a função
 * logo depois da resposta. O sync morria no meio da preparação, sem rodar
 * `catch` nem `finally`, e deixava a trava presa. Foi isso — e não o limite da
 * função, como se supôs antes — que parou a entrada de inadimplentes em 22 e
 * 25/09.
 *
 * Quem usa isto continua limitado pelo tempo máximo da função na Vercel; o que
 * sai é só o corte da própria API, que existe para requisição de usuário.
 */
export const SemTimeout = () => SetMetadata(SEM_TIMEOUT_KEY, true);
