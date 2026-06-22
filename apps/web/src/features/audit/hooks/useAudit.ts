import { useState, useEffect, useMemo } from 'react';
import { AuditLog, AuditFilters } from '../types';
import { auditService } from '../services/audit.service';

export function useAudit() {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filters, setFilters] = useState<AuditFilters>({ search: '', module: '', action: '' });

    useEffect(() => {
        const fetch = async () => {
            setIsLoading(true);
            setError(null);
            try {
                const data: AuditLog[] = await auditService.list({ module: filters.module || undefined });
                setLogs(data);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao carregar logs de auditoria');
                setLogs([]);
            } finally {
                setIsLoading(false);
            }
        };
        fetch();
    }, [filters.module]);

    const filteredLogs = useMemo(() => {
        return logs.filter(log => {
            if (filters.action && log.action !== filters.action) return false;
            if (filters.search) {
                const q = filters.search.toLowerCase();
                return (
                    log.userName.toLowerCase().includes(q) ||
                    log.action.toLowerCase().includes(q) ||
                    log.module.toLowerCase().includes(q) ||
                    (log.details ?? '').toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [logs, filters]);

    const updateFilters = (partial: Partial<AuditFilters>) => {
        setFilters(prev => ({ ...prev, ...partial }));
    };

    return { logs: filteredLogs, isLoading, error, filters, updateFilters };
}
