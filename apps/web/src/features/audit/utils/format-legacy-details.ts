/**
 * Traduz o campo `details` dos logs ANTIGOS, gravados como URL crua
 * (`PUT /api/negotiations/f2214389-.../archive`).
 *
 * O AuditInterceptor do backend já grava frase legível para logs novos, mas 170
 * dos ~500 registros existentes foram criados antes disso. A tradução é feita na
 * EXIBIÇÃO, não por migração: reescrever `details` no banco significa reescrever
 * histórico de auditoria, e o valor original tem de continuar disponível — quem
 * audita precisa poder ver o que foi realmente gravado. O texto cru segue no
 * atributo `title` da célula.
 *
 * Os mapas espelham os do AuditInterceptor de propósito: aqui só precisam cobrir
 * os padrões que já existem na base, não as rotas futuras.
 */

const ENTITIES: Record<string, string> = {
    users: 'usuário',
    customers: 'inadimplente',
    debtors: 'inadimplente',
    'financial-titles': 'dívida',
    negotiations: 'negociação',
    payments: 'pagamento',
    receipts: 'comprovante',
    notifications: 'notificação',
    settings: 'configuração',
    campaigns: 'campanha',
    commissions: 'comissão',
    'payment-methods': 'forma de pagamento',
};

const VERBS: Record<string, string> = {
    POST: 'Criou',
    PUT: 'Atualizou',
    PATCH: 'Atualizou',
    DELETE: 'Excluiu',
    GET: 'Consultou',
};

const SUBACTIONS: Record<string, string> = {
    read: 'Marcou {a} {e} como lida',
    archive: 'Arquivou {a} {e}',
    unarchive: 'Desarquivou {a} {e}',
    'POST notes': 'Adicionou anotação {ao} {e}',
    'DELETE notes': 'Excluiu anotação {do} {e}',
    'manual-approval': 'Aprovou manualmente {a} {e}',
    status: 'Alterou o status {do} {e}',
    cancel: 'Cancelou {a} {e}',
    restore: 'Restaurou {a} {e}',
    import: 'Importou {e}s em lote',
};

const FEMININE = new Set(['negociação', 'notificação', 'configuração', 'dívida', 'campanha', 'comissão', 'forma de pagamento']);

const RAW_URL = /^(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)(.*)$/;
const ID_LIKE = /^[0-9]+$|^c[a-z0-9]{20,}$/i;
const UUID_LIKE = /^[0-9a-f-]{8,}$/i;

/** O sufixo genérico das falhas antigas não dizia nada além de "deu erro". */
const LEGACY_FAILURE_SUFFIX = /\s*—\s*Falha ao processar solicitação\s*$/;

export function formatLegacyDetails(details: string | null | undefined): string {
    if (!details) return '—';

    const match = details.match(RAW_URL);
    if (!match) return details; // já é frase legível (log novo ou texto do front)

    const [, method, path, rest] = match;
    const failed = LEGACY_FAILURE_SUFFIX.test(rest) || LEGACY_FAILURE_SUFFIX.test(details);

    const parts = path.split('?')[0].replace(/^\/api\//, '').split('/').filter(Boolean);
    if (parts.length === 0) return details;

    const segment = parts[0];
    const entity = ENTITIES[segment];
    // Rota que não conhecemos: melhor devolver o texto cru do que inventar frase.
    if (!entity) return details;

    const feminine = FEMININE.has(entity);
    const fill = (t: string) =>
        t
            .replace('{ao}', feminine ? 'à' : 'ao')
            .replace('{do}', feminine ? 'da' : 'do')
            .replace('{a}', feminine ? 'a' : 'o')
            .replace('{e}', entity);

    // Descarta ids à direita antes de decidir a sub-ação.
    const tail = parts.slice(1);
    while (tail.length > 0 && (ID_LIKE.test(tail[tail.length - 1]) || UUID_LIKE.test(tail[tail.length - 1]))) {
        tail.pop();
    }

    let phrase: string;
    const last = tail[tail.length - 1];
    const template = last ? (SUBACTIONS[`${method} ${last}`] ?? SUBACTIONS[last]) : undefined;
    if (template) {
        phrase = fill(template);
    } else {
        const verb = VERBS[method] ?? method;
        const collection = parts.length === 1;
        const article = collection ? (feminine ? 'uma' : 'um') : feminine ? 'a' : 'o';
        phrase = `${verb} ${article} ${entity}`;
    }

    return failed ? `${phrase} — falhou` : phrase;
}
