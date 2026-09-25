import { RequestTimeoutException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { TimeoutInterceptor } from './timeout.interceptor';
import { SEM_TIMEOUT_KEY } from '../decorators/sem-timeout.decorator';
import { FinancialSyncController } from '../../modules/financial-sync/presentation/financial-sync.controller';
import { BigQueryWritebackController } from '../../modules/bigquery-writeback/presentation/bigquery-writeback.controller';
import { UsersController } from '../../modules/users/presentation/users.controller';

/** Resposta que só chega depois de `ms` — simula um handler lento. */
const lento = (ms: number) =>
  new Observable<string>((sub) => {
    const t = setTimeout(() => { sub.next('ok'); sub.complete(); }, ms);
    return () => clearTimeout(t);
  });

const contexto = (handler: () => void, classe: any = class {}) =>
  ({ getHandler: () => handler, getClass: () => classe }) as any;

describe('TimeoutInterceptor', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('corta requisicao comum em 30 s com 408', async () => {
    const interceptor = new TimeoutInterceptor(new Reflector());
    const handler = () => {};

    const resultado = new Promise((resolve, reject) =>
      interceptor.intercept(contexto(handler), { handle: () => lento(120_000) }).subscribe({ next: resolve, error: reject }),
    );
    jest.advanceTimersByTime(30_001);

    await expect(resultado).rejects.toBeInstanceOf(RequestTimeoutException);
  });

  /**
   * Regressao de 25/09/2026. O sync de inadimplentes leva ~110 s; o corte de
   * 30 s respondia 408, a Vercel congelava a funcao e o sync morria sem liberar
   * a trava. A entrada de inadimplentes parou em 22 e 25/09 por isso.
   */
  it('deixa passar rota marcada com @SemTimeout, mesmo lenta', async () => {
    const interceptor = new TimeoutInterceptor(new Reflector());
    const handler = () => {};
    Reflect.defineMetadata(SEM_TIMEOUT_KEY, true, handler);

    const resultado = new Promise((resolve, reject) =>
      interceptor.intercept(contexto(handler), { handle: () => lento(120_000) }).subscribe({ next: resolve, error: reject }),
    );
    jest.advanceTimersByTime(120_001);

    await expect(resultado).resolves.toBe('ok');
  });
});

/**
 * Guarda as rotas que PRECISAM da isencao. Se alguem tirar o @SemTimeout de um
 * cron, o sintoma nao aparece em teste nenhum nem na tela: aparece dias depois,
 * quando alguem pergunta por que parou de entrar inadimplente.
 */
describe('rotas longas continuam isentas do corte', () => {
  const reflector = new Reflector();
  const isenta = (classe: any, metodo: string) =>
    reflector.get<boolean>(SEM_TIMEOUT_KEY, classe.prototype[metodo]) === true;

  it.each([
    [FinancialSyncController, 'runFromCron'],
    [FinancialSyncController, 'run'],
    [BigQueryWritebackController, 'flush'],
    [BigQueryWritebackController, 'flushManual'],
    [UsersController, 'syncRhFromCron'],
    [UsersController, 'syncRh'],
  ])('%p.%s', (classe, metodo) => {
    expect(isenta(classe, metodo)).toBe(true);
  });
});
