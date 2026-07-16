'use client';

import { useState, useEffect, useMemo } from 'react';
import { User, ActivityLog } from '@/types';
import { auditService } from '@/features/audit/services/audit.service';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FloatingLabelSelect } from '@/components/ui/FloatingLabelInput';
import { Button } from '@/components/ui/Button';
import { ClipboardList, Search, X } from 'lucide-react';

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
};

// Ações que não aparecem no filtro (obsoletas ou substituídas)
const ACTION_HIDDEN = new Set(['Login']);

// Labels de exibição para ações (não afeta o valor no banco, só o display)
const ACTION_LABELS: Record<string, string> = {
    'Criar': 'Criar Usuário',
    'Criação': 'Inserção',
};

const ACTION_VARIANTS: Record<string, 'success' | 'info' | 'danger' | 'warning' | 'purple' | 'default'> = {
    'Criação': 'success',
    'Criar': 'success',
    'Atualização': 'info',
    'Exclusão': 'danger',
    'Exportação': 'purple',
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

export function Audit({ currentUser }: AuditProps) {
    const [logs, setLogs] = useState<ActivityLog[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [moduleFilter, setModuleFilter] = useState('all');
    const [actionFilter, setActionFilter] = useState('all');

    useEffect(() => {
        auditService.list()
            .then((data: ActivityLog[]) =>
                setLogs(data.map(l => ({ ...l, module: normalizeModule(l.module) })))
            )
            .catch(() => setLogs([]))
            .finally(() => setIsLoading(false));
    }, []);

    const modules = useMemo(() => {
        const set = new Set(logs.map(l => l.module));
        return Array.from(set).sort();
    }, [logs]);

    const actions = useMemo(() => {
        const set = new Set(logs.map(l => l.action).filter(a => !ACTION_HIDDEN.has(a)));
        return Array.from(set).sort();
    }, [logs]);

    const filtered = useMemo(() => {
        return logs.filter(log => {
            if (moduleFilter !== 'all' && log.module !== moduleFilter) return false;
            if (actionFilter !== 'all' && log.action !== actionFilter) return false;
            if (search) {
                const q = search.toLowerCase();
                const matchUser = (log.userName ?? '').toLowerCase().includes(q);
                const matchDetails = (log.details ?? '').toLowerCase().includes(q);
                const matchAction = log.action.toLowerCase().includes(q);
                if (!matchUser && !matchDetails && !matchAction) return false;
            }
            return true;
        });
    }, [logs, moduleFilter, actionFilter, search]);

    const hasFilters = search || moduleFilter !== 'all' || actionFilter !== 'all';

    const clearFilters = () => {
        setSearch('');
        setModuleFilter('all');
        setActionFilter('all');
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
            <div className="flex items-center gap-3 mb-6">
                <ClipboardList className="w-6 h-6 text-blue-600" />
                <div>
                    <h1 className="text-[22px] font-bold text-[#202427]">Auditoria</h1>
                    <p className="text-[14px] text-[#71717a]">Histórico de todas as ações realizadas no sistema</p>
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <Card className="p-4 text-center">
                    <p className="text-2xl font-bold text-gray-900">{logs.length}</p>
                    <p className="text-xs text-gray-500 mt-1">Total de registros</p>
                </Card>
                <Card className="p-4 text-center">
                    <p className="text-2xl font-bold text-gray-900">{filtered.length}</p>
                    <p className="text-xs text-gray-500 mt-1">Exibindo</p>
                </Card>
                <Card className="p-4 text-center">
                    <p className="text-2xl font-bold text-gray-900">
                        {new Set(logs.map(l => l.userId)).size}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Usuários</p>
                </Card>
                <Card className="p-4 text-center">
                    <p className="text-2xl font-bold text-gray-900">{modules.length}</p>
                    <p className="text-xs text-gray-500 mt-1">Módulos</p>
                </Card>
            </div>

            <Card className="p-4 mb-4">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Buscar por usuário, ação ou detalhes..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-lg text-[14px] text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>
                    <FloatingLabelSelect
                        label="Módulo"
                        value={moduleFilter}
                        onChange={e => setModuleFilter(e.target.value)}
                    >
                        <option value="all">Todos os módulos</option>
                        {modules.map(m => (
                            <option key={m} value={m}>{MODULE_LABELS[m] ?? m}</option>
                        ))}
                    </FloatingLabelSelect>
                    <FloatingLabelSelect
                        label="Ação"
                        value={actionFilter}
                        onChange={e => setActionFilter(e.target.value)}
                    >
                        <option value="all">Todas as ações</option>
                        {actions.map(a => (
                            <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>
                        ))}
                    </FloatingLabelSelect>
                    {hasFilters && (
                        <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>
                            Limpar
                        </Button>
                    )}
                </div>
            </Card>

            {filtered.length === 0 ? (
                <EmptyState
                    icon={ClipboardList}
                    title="Nenhum registro encontrado"
                    description={hasFilters ? 'Tente ajustar os filtros aplicados.' : 'Nenhuma ação registrada ainda.'}
                />
            ) : (
                <Card>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-gray-200">
                                    <th className="text-left p-4 text-[12px] font-bold text-[#202427] uppercase whitespace-nowrap">Data / Hora</th>
                                    <th className="text-left p-4 text-[12px] font-bold text-[#202427] uppercase">Usuário</th>
                                    <th className="text-left p-4 text-[12px] font-bold text-[#202427] uppercase">Ação</th>
                                    <th className="text-left p-4 text-[12px] font-bold text-[#202427] uppercase">Módulo</th>
                                    <th className="text-left p-4 text-[12px] font-bold text-[#202427] uppercase">Detalhes</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map(log => (
                                    <tr key={log.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                                        <td className="p-4 text-[13px] text-gray-500 whitespace-nowrap">
                                            {formatDateTime(log.createdAt)}
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
                                                    {(log.userName ?? '?').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                                                </div>
                                                <span className="text-[14px] text-[#202427] font-medium">{log.userName ?? '—'}</span>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <Badge variant={ACTION_VARIANTS[log.action] ?? 'default'} size="sm">
                                                {ACTION_LABELS[log.action] ?? log.action}
                                            </Badge>
                                        </td>
                                        <td className="p-4">
                                            <Badge variant="default" size="sm">
                                                {MODULE_LABELS[log.module] ?? log.module}
                                            </Badge>
                                        </td>
                                        <td className="p-4 text-[13px] text-gray-600 max-w-xs truncate" title={log.details}>
                                            {log.details ?? '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}
        </div>
    );
}
