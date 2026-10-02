import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap, catchError, throwError } from 'rxjs';
import { AuditRepository } from '../../modules/audit/infra/audit.repository';
import { clientIp, clientUserAgent } from '../utils/request-context';

const METHOD_TO_ACTION: Record<string, string> = {
  POST: 'Criação',
  PUT: 'Atualização',
  PATCH: 'Atualização',
  DELETE: 'Exclusão',
};

// Chave = segmento da rota. Aceita prefixo de dois níveis ("billing/charges"),
// porque só o primeiro nível colapsaria todo o módulo de billing em "billing" e
// nada seria auditado. Ver resolveSegment.
//
// ATENÇÃO: um segmento fora deste mapa NÃO É AUDITADO — o interceptor faz
// `return next.handle()` e a requisição passa sem registro. Ao criar controller
// novo que muta dados, adicione aqui, senão a trilha nasce com ponto cego.
const SEGMENT_TO_MODULE: Record<string, string> = {
  users: 'usuários',
  // O controller é `customers`; `debtors` é o nome antigo da rota e fica como
  // alias porque ainda existem 3 logs históricos gravados com ele.
  customers: 'devedores',
  debtors: 'devedores',
  'financial-titles': 'devedores',
  'financial-sync': 'devedores',
  negotiations: 'negociações',
  'billing/negotiations': 'negociações',
  payments: 'pagamentos',
  'billing/payments': 'pagamentos',
  'billing/charges': 'pagamentos',
  'payment-methods': 'pagamentos',
  commissions: 'comissões',
  campaigns: 'campanhas',
  receipts: 'comprovantes',
  reports: 'relatórios',
  notifications: 'notificações',
  settings: 'configurações',
};

const SKIP_PREFIXES = ['/api/auth', '/api/audit'];

// Nome no singular da entidade, para montar frase em português.
const SEGMENT_TO_ENTITY: Record<string, string> = {
  users: 'usuário',
  customers: 'inadimplente',
  debtors: 'inadimplente',
  'financial-titles': 'dívida',
  'financial-sync': 'sincronização financeira',
  negotiations: 'negociação',
  'billing/negotiations': 'plano de cobrança',
  payments: 'pagamento',
  'billing/payments': 'pagamento',
  'billing/charges': 'cobrança',
  'payment-methods': 'forma de pagamento',
  commissions: 'comissão',
  campaigns: 'campanha',
  receipts: 'comprovante',
  reports: 'relatório',
  notifications: 'notificação',
  settings: 'configuração',
};

// Verbo por método HTTP, concordando com o artigo definido de cada gênero.
const METHOD_TO_VERB: Record<string, string> = {
  POST: 'Criou',
  PUT: 'Atualizou',
  PATCH: 'Atualizou',
  DELETE: 'Excluiu',
};

// Sub-recursos e sub-ações: a última parte da URL descreve melhor o que houve do
// que o verbo do método. Ex.: PUT /negotiations/:id/archive não é "atualizou uma
// negociação", é "arquivou". Chave = último segmento da rota.
//
// São templates, e não rótulos soltos, porque a preposição muda com a frase: um
// concatenador único produzia "Alterou o status o comprovante" e "Adicionou
// anotação a negociação". Placeholders: {a} artigo definido, {do} de+artigo,
// {ao} a+artigo, {e} entidade.
const SUBACTION_TEMPLATES: Record<string, string> = {
  read: 'Marcou {a} {e} como lida',
  archive: 'Arquivou {a} {e}',
  unarchive: 'Desarquivou {a} {e}',
  'POST notes': 'Adicionou anotação {ao} {e}',
  'DELETE notes': 'Excluiu anotação {do} {e}',
  'manual-approval': 'Aprovou manualmente {a} {e}',
  status: 'Alterou o status {do} {e}',
  cancel: 'Cancelou {a} {e}',
  refund: 'Estornou {a} {e}',
  confirm: 'Confirmou {a} {e}',
  'confirm-manual': 'Confirmou manualmente {a} {e}',
  discard: 'Descartou {a} {e}',
  restore: 'Restaurou {a} {e}',
  // Importação/sincronização e sub-rotas de cobrança
  import: 'Importou {e}s em lote',
  run: 'Disparou {a} {e}',
  'force-fail': 'Forçou falha {na} {e}',
  refresh: 'Atualizou o status {do} {e}',
  attempts: 'Registrou tentativa de pagamento {na} {e}',
  rules: 'Atualizou as regras de {e}',
  pix: 'Gerou cobrança PIX',
  boleto: 'Gerou cobrança por boleto',
  card: 'Gerou cobrança por cartão',
  'card-link': 'Gerou link de cobrança por cartão',
  capture: 'Capturou o pagamento {do} {e}',
};

const FEMININE = new Set([
  'negociação',
  'notificação',
  'configuração',
  'dívida',
  'cobrança',
  'forma de pagamento',
  'comissão',
  'campanha',
  'sincronização financeira',
]);

// uuid, cuid ou id numérico — serve para descartar o id à direita da rota antes de
// decidir qual sub-ação a URL descreve.
function isIdLike(part: string): boolean {
  return /^[0-9]+$/.test(part) || /^c[a-z0-9]{20,}$/i.test(part) || /^[0-9a-f-]{8,}$/i.test(part);
}

/**
 * Segmento de rota usado como chave dos mapas acima.
 *
 * Tenta o prefixo de DOIS níveis antes do de um. Sem isso, `/api/billing/charges`
 * resolveria para "billing" — que não está no mapa — e todo o módulo de cobrança
 * passaria sem auditoria, que é exatamente o que acontecia.
 */
function resolveSegment(url: string): string | undefined {
  const parts = url.split('?')[0].replace('/api/', '').split('/').filter(Boolean);
  if (parts.length === 0) return undefined;
  const twoLevel = parts.slice(0, 2).join('/');
  if (parts.length > 1 && SEGMENT_TO_MODULE[twoLevel]) return twoLevel;
  return SEGMENT_TO_MODULE[parts[0]] ? parts[0] : undefined;
}

/**
 * Frase legível para a coluna "Detalhes" da auditoria.
 *
 * Antes gravava a URL crua (`POST /api/negotiations`), que era 34% da base e não
 * dizia nada a quem audita. O `entityId` continua salvo no próprio registro, então
 * nada de rastreabilidade se perde ao trocar a URL por texto.
 */
function describeRequest(method: string, url: string, segment: string): string {
  const entity = SEGMENT_TO_ENTITY[segment] ?? segment;
  const feminine = FEMININE.has(entity);
  const definite = feminine ? 'a' : 'o';
  const fill = (t: string) =>
    t
      .replace('{ao}', feminine ? 'à' : 'ao')
      .replace('{do}', feminine ? 'da' : 'do')
      .replace('{na}', feminine ? 'na' : 'no')
      .replace('{a}', definite)
      .replace('{e}', entity);

  const parts = url.split('?')[0].replace('/api/', '').split('/').filter(Boolean);
  // O que vem DEPOIS do segmento — o segmento pode ter dois níveis
  // ("billing/charges"), então não dá para assumir que sobra tudo a partir de 1.
  const tail = parts.slice(segment.split('/').length);
  // Descarta ids à direita: em DELETE /customers/:id/notes/:noteId o que descreve
  // a ação é "notes", não o uuid do fim.
  while (tail.length > 0 && isIdLike(tail[tail.length - 1])) tail.pop();

  const last = tail[tail.length - 1];
  if (last) {
    // Chave com método tem precedência: "notes" significa adicionar no POST e
    // excluir no DELETE, e uma frase só não cobre os dois.
    const template = SUBACTION_TEMPLATES[`${method} ${last}`] ?? SUBACTION_TEMPLATES[last];
    if (template) return fill(template);
  }

  const verb = METHOD_TO_VERB[method] ?? method;
  // Rota sem :id é a coleção: criação de registro novo pede artigo indefinido
  // ("Criou uma negociação"), enquanto operar sobre :id pede o definido
  // ("Atualizou o usuário").
  const collection = parts.length === segment.split('/').length;
  const article = collection ? (feminine ? 'uma' : 'um') : definite;
  return `${verb} ${article} ${entity}`;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(private readonly auditRepository: AuditRepository) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const { method, url, user, params } = req;

    const action = METHOD_TO_ACTION[method];
    if (!action || !user) return next.handle();
    if (SKIP_PREFIXES.some(p => url.startsWith(p))) return next.handle();

    const segment = resolveSegment(url);
    const module = segment ? SEGMENT_TO_MODULE[segment] : undefined;
    if (!module || !segment) return next.handle();

    const entityType = segment;
    const base = {
      userId: user.id,
      module,
      entityId: params?.id ?? undefined,
      entityType,
      ipAddress: clientIp(req),
      // Ver request-context.ts: evidência para contestar autoria (VULN-005).
      userAgent: clientUserAgent(req),
      sessionId: typeof user.sid === 'string' ? user.sid : undefined,
    };

    const description = describeRequest(method, url, segment);

    return next.handle().pipe(
      tap(() => {
        this.auditRepository
          .create({ ...base, action, details: description })
          .catch(err => this.logger.warn(`Falha ao registrar auditoria: ${err?.message}`));
      }),
      catchError(err => {
        // No caminho de falha o motivo importa mais que a rota: guarda a mensagem
        // do erro em vez do genérico "Falha ao processar solicitação", que não
        // distinguia validação recusada de erro de banco.
        const reason = typeof err?.message === 'string' ? err.message.slice(0, 200) : 'erro desconhecido';
        this.auditRepository
          .create({ ...base, action: 'Falha', details: `${description} — falhou: ${reason}` })
          .catch(e => this.logger.warn(`Falha ao registrar auditoria de erro: ${e?.message}`));
        return throwError(() => err);
      }),
    );
  }
}
