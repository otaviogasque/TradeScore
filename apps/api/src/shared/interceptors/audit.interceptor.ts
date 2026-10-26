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
// Segmento fora deste mapa AINDA É AUDITADO, com o próprio segmento como
// módulo (ver resolveSegment) — antes passava sem registro, e foi assim que o
// guia e o envio manual ao BigQuery ficaram fora da trilha. Ao criar controller
// novo que muta dados, adicione aqui para ganhar um nome legível.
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
  guide: 'guia',
  'bigquery-writeback': 'integrações',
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
  guide: 'seção do guia',
  'bigquery-writeback': 'devolução ao BigQuery',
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
  // Sub-rotas que caíam na frase genérica do método e diziam outra coisa
  // ("Criou o inadimplente" ao pôr na blacklist, "Excluiu o inadimplente" ao
  // apagar um endereço).
  'POST blacklist': 'Adicionou {a} {e} à blacklist',
  'DELETE blacklist': 'Removeu {a} {e} da blacklist',
  'POST addresses': 'Adicionou endereço {ao} {e}',
  'PUT addresses': 'Atualizou endereço {do} {e}',
  'DELETE addresses': 'Excluiu endereço {do} {e}',
  primary: 'Definiu o endereço principal {do} {e}',
  close: 'Encerrou {a} {e}',
  'read-all': 'Marcou todas as notificações como lidas',
  'sync-rh': 'Sincronizou os usuários com o RH',
  permissions: 'Alterou as permissões {do} {e}',
  'generate-link': 'Gerou link de pagamento',
  'charge-plans': 'Gerou as cobranças da negociação',
  'flush-manual': 'Enviou manualmente os status pendentes ao BigQuery',
  config: 'Atualizou a configuração de {e}',
  title: 'Renomeou {a} {e}',
  'bank-details': 'Alterou os dados bancários {do} {e}',
  'POST sections': 'Criou uma seção do guia',
};

// Sub-ações cuja frase depende da decisão enviada no corpo — sem isto o log
// dizia "Atualizou a negociação" tanto para aprovar quanto para rejeitar.
function describeFromBody(last: string | undefined, body: any): string | undefined {
  if (last === 'discount-approval') {
    if (body?.decision === 'approved') return 'Aprovou a negociação (desconto acima do limite ou parcelamento em 24x+)';
    if (body?.decision === 'rejected') return 'Rejeitou a negociação (desconto acima do limite ou parcelamento em 24x+)';
  }
  if (last === 'status' && typeof body?.status === 'string') {
    const decisao: Record<string, string> = { validado: 'Validou', rejeitado: 'Rejeitou', pendente: 'Voltou para pendente' };
    if (decisao[body.status]) return `${decisao[body.status]} o comprovante`;
  }
  return undefined;
}

// Parâmetro de rota que identifica o registro — nem toda rota chama de `id`.
function entityIdFrom(params: Record<string, unknown> | undefined): string | undefined {
  const value = params?.id ?? params?.negotiationId ?? params?.key ?? params?.sectionId ?? params?.chargeId;
  return typeof value === 'string' ? value : undefined;
}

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
  'seção do guia',
  'devolução ao BigQuery',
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
  // Fora do mapa também volta o primeiro segmento: escrita sem nome legível
  // ainda entra na trilha, em vez de passar em silêncio.
  return parts[0];
}

/**
 * Frase legível para a coluna "Detalhes" da auditoria.
 *
 * Antes gravava a URL crua (`POST /api/negotiations`), que era 34% da base e não
 * dizia nada a quem audita. O `entityId` continua salvo no próprio registro, então
 * nada de rastreabilidade se perde ao trocar a URL por texto.
 */
function describeRequest(method: string, url: string, segment: string, body?: any): string {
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
  const fromBody = describeFromBody(last, body);
  if (fromBody) return fromBody;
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
    if (!segment) return next.handle();
    const module = SEGMENT_TO_MODULE[segment] ?? segment;

    const entityType = segment;
    const base = {
      userId: user.id,
      module,
      entityId: entityIdFrom(params),
      entityType,
      ipAddress: clientIp(req),
      // Ver request-context.ts: evidência para contestar autoria (VULN-005).
      userAgent: clientUserAgent(req),
      sessionId: typeof user.sid === 'string' ? user.sid : undefined,
    };

    const description = describeRequest(method, url, segment, req.body);

    return next.handle().pipe(
      tap((response) => {
        // POST na coleção cria o registro: o id só existe na resposta.
        const createdId = !base.entityId && typeof response?.id === 'string' ? response.id : undefined;
        this.auditRepository
          .create({ ...base, ...(createdId && { entityId: createdId }), action, details: description })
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
