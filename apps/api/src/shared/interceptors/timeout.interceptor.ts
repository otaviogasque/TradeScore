import { Injectable, NestInterceptor, ExecutionContext, CallHandler, RequestTimeoutException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { SEM_TIMEOUT_KEY } from '../decorators/sem-timeout.decorator';

const TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT_MS ?? '30000', 10);

@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // Rotas marcadas com @SemTimeout() (crons de sincronização) passam direto —
    // ver o decorator para o porquê.
    const isenta = this.reflector.getAllAndOverride<boolean>(SEM_TIMEOUT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isenta) return next.handle();

    return next.handle().pipe(
      timeout(TIMEOUT_MS),
      catchError(err => {
        if (err instanceof TimeoutError) {
          return throwError(() => new RequestTimeoutException('Tempo limite da requisição excedido'));
        }
        return throwError(() => err);
      }),
    );
  }
}
