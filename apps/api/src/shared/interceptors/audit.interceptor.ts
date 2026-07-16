import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap, catchError, throwError } from 'rxjs';
import { AuditRepository } from '../../modules/audit/infra/audit.repository';

const METHOD_TO_ACTION: Record<string, string> = {
  POST: 'Criação',
  PUT: 'Atualização',
  PATCH: 'Atualização',
  DELETE: 'Exclusão',
};

const SEGMENT_TO_MODULE: Record<string, string> = {
  users: 'usuários',
  debtors: 'devedores',
  negotiations: 'negociações',
  payments: 'pagamentos',
  receipts: 'comprovantes',
  reports: 'relatórios',
  notifications: 'notificações',
  settings: 'configurações',
};

const SKIP_PREFIXES = ['/api/auth', '/api/audit'];

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(private readonly auditRepository: AuditRepository) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const { method, url, user, params, headers, ip } = req;

    const action = METHOD_TO_ACTION[method];
    if (!action || !user) return next.handle();
    if (SKIP_PREFIXES.some(p => url.startsWith(p))) return next.handle();

    const segment = url.replace('/api/', '').split('/')[0].split('?')[0];
    const module = SEGMENT_TO_MODULE[segment];
    if (!module) return next.handle();

    const ipAddress: string = (headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? ip ?? 'unknown';
    const entityType = segment;
    const base = { userId: user.id, module, entityId: params?.id ?? undefined, entityType, ipAddress };

    return next.handle().pipe(
      tap(() => {
        this.auditRepository
          .create({ ...base, action, details: `${method} ${url}` })
          .catch(err => this.logger.warn(`Falha ao registrar auditoria: ${err?.message}`));
      }),
      catchError(err => {
        this.auditRepository
          .create({ ...base, action: 'Falha', details: `${method} ${url} — Falha ao processar solicitação` })
          .catch(e => this.logger.warn(`Falha ao registrar auditoria de erro: ${e?.message}`));
        return throwError(() => err);
      }),
    );
  }
}
