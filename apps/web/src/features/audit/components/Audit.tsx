'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { User, ActivityLog } from '@/types';
import { auditService, AuditStats } from '@/features/audit/services/audit.service';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Button } from '@/components/ui/Button';
import { PageShell, PageBar, TableFrame, TableColumn } from '@/components/layout/PageShell';
import { formatLegacyDetails } from '@/features/audit/utils/format-legacy-details';
import { ClipboardList, Search, X, ChevronLeft, ChevronRight } from 'lucide-react';

interface AuditProps {
    currentUser: User;
}

// Aliases legados gravados antes da normalização dos módulos
const MODULE_NORMALIZE: Record<string, string> = {
    'inadimplentes': 'devedores',
    'negociacoes': 'negociações',
    'auth': 'autenticação',
    'Autenticação': 'autenticação',
};

const normalizeModule = (m: string) => MODULE_NORMALIZE[m] ?? m;

const MODULE_LABELS: Record<string, string> = {
    'devedores': 'Devedores',
    'negociações': 'Negociações',
    'usuários': 'Usuários',
    'pagamentos': 'Pagamentos',
    'comissões': 'Comissões',
    'configurações': 'Configurações',
    'relatórios': 'Relatórios',
    'comprovantes': 'Comprovantes',
    'notificações': 'Notificações',
    'autenticação': 'Autenticação',
    // Módulo novo: o AuditInterceptor passou a auditar /campaigns, que antes não
    // gerava log nenhum. Sem esta entrada o dropdown mostraria "campanhas" cru.
    'campanhas': 'Campanhas',
    // Passaram a ser auditados quando o interceptor deixou de ignorar rotas fora do mapa.
    'guia': 'Guia',
    'integrações': 'Integrações',
};

// Ações que não aparecem no filtro (obsoletas ou substituídas).
//
// VAZIO de propósito. "Login" estava aqui como ação legada — substituída por
// "Login SAML" — mas ainda tem 46 registros na base, e esconder a opção do filtro
// tornava esses 46 impossíveis de filtrar. Numa trilha de auditoria, ação que existe
// no banco tem de ser filtrável: o filtro serve para investigar o histórico, não
// para refletir o que o sistema grava hoje.
const ACTION_HIDDEN = new Set<string>([]);

// Labels de exibição para ações (não afeta o valor no banco, só o display)
const ACTION_LABELS: Record<string, string> = {
    'Criação': 'Inserção',
};

const ACTION_VARIANTS: Record<string, 'success' | 'info' | 'danger' | 'warning' | 'purple' | 'default'> = {
    'Criação': 'success',
    'Criar': 'success',
    'Atualização': 'info',
    'Exclusão': 'danger',
    'Exportação': 'purple',
    'Exportar': 'purple',
    'Login': 'warning',
    'Logout': 'warning',
};

function formatDateTime(date: string): string {
    if (!date) return '-';
    return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(date));
}

// "Chrome 141 · Windows" a partir do User-Agent — o valor cru fica no `title`.
// Aproximado de propósito: serve para bater o olho e ver que dois registros da
// mesma sessão vieram de navegadores diferentes, não para identificar versão exata.
function shortUserAgent(ua: string): string {
    const navegador =
        ua.match(/Edg\/(\d+)/) ? `Edge ${ua.match(/Edg\/(\d+)/)![1]}`
        : ua.match(/OPR\/(\d+)/) ? `Opera ${ua.match(/OPR\/(\d+)/)![1]}`
        : ua.match(/Firefox\/(\d+)/) ? `Firefox ${ua.match(/Firefox\/(\d+)/)![1]}`
        : ua.match(/Chrome\/(\d+)/) ? `Chrome ${ua.match(/Chrome\/(\d+)/)![1]}`
        : ua.match(/Version\/(\d+).*Safari/) ? `Safari ${ua.match(/Version\/(\d+)/)![1]}`
        : ua.split(/[\s/]/)[0] || 'Desconhecido';
    const sistema =
        /Windows/.test(ua) ? 'Windows'
        : /Android/.test(ua) ? 'Android'
        : /iPhone|iPad/.test(ua) ? 'iOS'
        : /Mac OS X/.test(ua) ? 'macOS'
        : /Linux/.test(ua) ? 'Linux'
        : '';
    return sistema ? `${navegador} · ${sistema}` : navegador;
}

/**
 * IP, navegador e sessão de quem agiu (VULN-005). O token de acesso vale para
 * quem o tiver, então a autoria de uma ação se contesta pela evidência: a mesma
 * sessão aparecendo em dois navegadores é sinal de token copiado.
 */
function AuditOrigin({ log }: { log: ActivityLog }) {
    const partes: { texto: string; titulo: string }[] = [];
    if (log.ipAddress && log.ipAddress !== 'unknown') partes.push({ texto: log.ipAddress, titulo: 'IP' });
    if (log.userAgent) partes.push({ texto: shortUserAgent(log.userAgent), titulo: log.userAgent });
    if (log.sessionId) partes.push({ texto: `sessão ${log.sessionId.slice(0, 8)}`, titulo: `Sessão ${log.sessionId}` });
    if (partes.length === 0) return null;
    return (
        <p className="text-caption text-text-secondary truncate">
            {partes.map((p, i) => (
                <span key={i} title={p.titulo}>
                    {i > 0 && ' · '}
                    {p.texto}
                </span>
            ))}
        </p>
    );
}

const ITEMS_PER_PAGE = 25;

// Larguras explícitas: o TableFrame usa table-fixed nas duas tabelas (cabeçalho e
// corpo) para alinharem. "Detalhes" fica sem width e absorve a sobra — é a coluna
// de texto livre, e a única que já truncava.
// Ação precisa dos ~240px por causa da badge mais larga ("Upload de Comprovante").
const AUDIT_COLUMNS: TableColumn[] = [
    { label: 'Data / Hora', width: '150px' },
    { label: 'Usuário', width: '190px' },
    // 290px: a etiqueta mais larga é 'Criar Rascunho de Negociação' (~240px com o
    // padding da etiqueta). A 245px ela transbordava por cima da coluna Módulo.
    { label: 'Ação', width: '290px' },
    { label: 'Módulo', width: '190px' },
    { label: 'Detalhes' },
];

export function Audit({ currentUser }: AuditProps) {
    const [logs, setLogs] = useState<ActivityLog[]>([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [stats, setStats] = useState<AuditStats | null>(null);
    const [statsFailed, setStatsFailed] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [moduleFilter, setModuleFilter] = useState('all');
    const [actionFilter, setActionFilter] = useState('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    // Stats (cards + opções dos dropdowns) — uma vez, sobre a base inteira,
    // sem baixar a lista de logs.
    //
    // O erro NÃO pode ser engolido: as opções de Módulo e Ação vêm daqui, então
    // uma falha aqui deixa os dois dropdowns só com "Todos os..." — visualmente
    // idêntico a "esta base não tem módulos nem ações", que é uma conclusão
    // errada e difícil de diagnosticar. Antes era `.catch(() => {})`.
    const loadStats = useCallback(() => {
        setStatsFailed(false);
        auditService.stats()
            .then(s => { setStats(s); setStatsFailed(false); })
            .catch(err => {
                console.error('GET /audit/stats falhou:', err);
                setStats(null);
                setStatsFailed(true);
            });
    }, []);

    useEffect(() => { loadStats(); }, [loadStats]);

    // Agrupa os módulos crus/legados do banco pelo seu valor normalizado — um
    // módulo exibido (ex.: "negociações") pode cobrir vários valores no banco
    // ("negociacoes", "negociações"), e o filtro precisa mandar todos eles.
    const moduleGroups = useMemo(() => {
        const map = new Map<string, string[]>();
        for (const raw of stats?.modules ?? []) {
            const norm = normalizeModule(raw);
            const arr = map.get(norm) ?? [];
            arr.push(raw);
            map.set(norm, arr);
        }
        return map;
    }, [stats]);

    const moduleOptions = useMemo(() => Array.from(moduleGroups.keys()).sort(), [moduleGroups]);
    const actionOptions = useMemo(
        () => (stats?.actions ?? []).filter(a => !ACTION_HIDDEN.has(a)).sort(),
        [stats],
    );

    // Debounce da busca — 300ms sem digitar antes de consultar o servidor.
    useEffect(() => {
        const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 300);
        return () => clearTimeout(t);
    }, [search]);

    // Lista paginada/filtrada no servidor — antes baixava TODOS os logs e
    // filtrava/paginava no navegador (a activity_logs cresce sem limite).
    useEffect(() => {
        setIsLoading(true);
        const moduleParam =
            moduleFilter !== 'all' ? (moduleGroups.get(moduleFilter) ?? [moduleFilter]).join(',') : undefined;
        auditService.listPaged({
            page,
            limit: ITEMS_PER_PAGE,
            search: debouncedSearch || undefined,
            module: moduleParam,
            action: actionFilter !== 'all' ? actionFilter : undefined,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
        })
            .then((res: any) => {
                const rows: ActivityLog[] = Array.isArray(res) ? res : (res?.data ?? []);
                setLogs(rows.map(l => ({ ...l, module: normalizeModule(l.module) })));
                setTotal(Array.isArray(res) ? rows.length : (res?.total ?? 0));
                setTotalPages(Array.isArray(res) ? 1 : (res?.totalPages ?? 1));
            })
            .catch(() => { setLogs([]); setTotal(0); setTotalPages(1); })
            .finally(() => setIsLoading(false));
    // moduleGroups fora das deps de propósito: um módulo só é selecionável
    // depois que stats (e portanto moduleGroups) já carregou, então a troca de
    // moduleFilter já dispara o efeito com o moduleGroups correto no closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, debouncedSearch, moduleFilter, actionFilter, startDate, endDate]);

    const handleModuleChange = (v: string) => { setModuleFilter(v); setPage(1); };
    const handleActionChange = (v: string) => { setActionFilter(v); setPage(1); };
    const handleStartDateChange = (v: string) => { setStartDate(v); setPage(1); };
    const handleEndDateChange = (v: string) => { setEndDate(v); setPage(1); };

    const hasFilters = search || moduleFilter !== 'all' || actionFilter !== 'all' || !!startDate || !!endDate;

    const clearFilters = () => {
        setSearch('');
        setModuleFilter('all');
        setActionFilter('all');
        setStartDate('');
        setEndDate('');
        setPage(1);
    };

    // Só o spinner de tela cheia no primeiro carregamento — trocar de
    // filtro/página não deve apagar a tela inteira.
    if (isLoading && logs.length === 0 && page === 1 && !hasFilters) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
            </div>
        );
    }

    return (
        <PageShell className="max-w-[1400px] mx-auto w-full">
            <PageBar className="flex items-center gap-3 mb-6">
                <ClipboardList className="w-6 h-6 text-brand" />
                <div>
                    <h1 className="text-heading-xl text-black">Auditoria</h1>
                    <p className="text-body-md text-text-secondary">Histórico de todas as ações realizadas no sistema</p>
                </div>
            </PageBar>

            <PageBar className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <Card className="p-4 text-center">
                    <p className="text-title-lg text-text-primary">{stats?.totalCount ?? 0}</p>
                    <p className="text-caption text-text-secondary mt-1">Total de registros</p>
                </Card>
                <Card className="p-4 text-center">
                    <p className="text-title-lg text-text-primary">{total}</p>
                    <p className="text-caption text-text-secondary mt-1">Exibindo</p>
                </Card>
                <Card className="p-4 text-center">
                    <p className="text-title-lg text-text-primary">{stats?.distinctUsers ?? 0}</p>
                    <p className="text-caption text-text-secondary mt-1">Usuários</p>
                </Card>
                <Card className="p-4 text-center">
                    <p className="text-title-lg text-text-primary">{moduleOptions.length}</p>
                    <p className="text-caption text-text-secondary mt-1">Módulos</p>
                </Card>
            </PageBar>

            {/* Sem isto, a falha do /audit/stats se disfarça de "esta base não tem
                módulos nem ações": os dois dropdowns ficam só com a opção "Todos". */}
            {statsFailed && (
                <PageBar className="p-4 mb-4 border-2 border-status-red rounded-sm bg-white">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-body-md text-text-primary">
                            Não foi possível carregar os módulos e ações. Os filtros de Módulo e Ação estão
                            indisponíveis — a lista abaixo continua funcionando.
                        </p>
                        <Button variant="outline" size="sm" onClick={loadStats}>Tentar novamente</Button>
                    </div>
                </PageBar>
            )}

            <TableFrame
                columns={AUDIT_COLUMNS}
                minWidth="1120px"
                headCellClassName="p-4"
                /* Barra de filtros DENTRO do card da tabela — antes era um card
                   separado logo acima, roubando altura da lista numa tela de altura
                   travada. Fica inline (não em modal como Inadimplentes/Negociações)
                   porque os quatro controles cabem numa linha e não expandem. */
                toolbar={
                <div className="flex flex-col sm:flex-row gap-3 p-4">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Buscar por usuário, ação ou detalhes..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full pl-9 pr-4 py-2.5 border-2 border-light-400 rounded-sm bg-white text-body-md text-text-primary placeholder-text-secondary focus:outline-none focus:border-[#0066ff] transition-colors"
                        />
                    </div>
                    <FloatingLabelSelect
                        label="Módulo"
                        value={moduleFilter}
                        onChange={e => handleModuleChange(e.target.value)}
                    >
                        <option value="all">Todos os módulos</option>
                        {moduleOptions.map(m => (
                            <option key={m} value={m}>{MODULE_LABELS[m] ?? m}</option>
                        ))}
                    </FloatingLabelSelect>
                    <FloatingLabelSelect
                        label="Ação"
                        value={actionFilter}
                        onChange={e => handleActionChange(e.target.value)}
                    >
                        <option value="all">Todas as ações</option>
                        {actionOptions.map(a => (
                            <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>
                        ))}
                    </FloatingLabelSelect>
                    <DateRangePicker
                        label="Período"
                        startDate={startDate}
                        endDate={endDate}
                        onStartDateChange={handleStartDateChange}
                        onEndDateChange={handleEndDateChange}
                    />
                    {hasFilters && (
                        <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>
                            Limpar
                        </Button>
                    )}
                </div>
                }
                /* O estado vazio virou LINHA da tabela, não um bloco que substitui o
                   card: com os filtros dentro do card, trocar o card pelo EmptyState
                   esconderia justamente os filtros que zeraram a lista — sem como
                   limpá-los. */
                footer={totalPages > 1 ? (
                        <div className="flex items-center justify-between p-4">
                            <p className="text-body-md text-text-secondary">
                                {(page - 1) * ITEMS_PER_PAGE + 1}–{Math.min(page * ITEMS_PER_PAGE, total)} de {total}
                            </p>
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" icon={ChevronLeft} onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                                    Anterior
                                </Button>
                                <span className="text-body-md text-text-secondary">Página {page} de {totalPages}</span>
                                <Button variant="outline" size="sm" icon={ChevronRight} onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                                    Próxima
                                </Button>
                            </div>
                        </div>
                    ) : undefined}
                >
                            <tbody>
                                {logs.length === 0 && (
                                    <tr>
                                        <td colSpan={AUDIT_COLUMNS.length} className="p-4">
                                            <EmptyState
                                                icon={ClipboardList}
                                                title="Nenhum registro encontrado"
                                                description={hasFilters ? 'Tente ajustar os filtros aplicados.' : 'Nenhuma ação registrada ainda.'}
                                            />
                                        </td>
                                    </tr>
                                )}
                                {logs.map(log => (
                                    <tr key={log.id} className="border-b border-light-400 hover:bg-light-200 transition-colors">
                                        <td className="p-4 text-body-sm text-text-secondary whitespace-nowrap">
                                            {formatDateTime(log.createdAt)}
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <div className="w-7 h-7 rounded-full bg-brand text-white flex items-center justify-center text-caption flex-shrink-0">
                                                    {(log.userName ?? '?').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="text-body-md text-text-primary">{log.userName ?? '—'}</span>
                                                    <AuditOrigin log={log} />
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <Badge variant={ACTION_VARIANTS[log.action] ?? 'default'}>
                                                {ACTION_LABELS[log.action] ?? log.action}
                                            </Badge>
                                        </td>
                                        <td className="p-4">
                                            <Badge variant="default">
                                                {MODULE_LABELS[log.module] ?? log.module}
                                            </Badge>
                                        </td>
                                        {/* Sem max-w-xs: com table-fixed a largura já vem do
                                            colgroup, e o cap de 320px deixaria a célula mais
                                            estreita que a coluna. O truncate continua valendo.
                                            O `title` guarda o valor CRU do banco — a tradução é
                                            só de exibição, e quem audita precisa do original. */}
                                        <td className="p-4 text-body-sm text-text-secondary truncate" title={log.details ?? undefined}>
                                            {formatLegacyDetails(log.details)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                </TableFrame>
        </PageShell>
    );
}
