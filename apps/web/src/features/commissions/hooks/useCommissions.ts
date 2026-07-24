import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { UserCommission, CommissionRule, CommissionFilters } from '../types';
import { commissionsService } from '../services/commissions.service';

export function useCommissions(filters?: CommissionFilters) {
    const [userCommissions, setUserCommissions] = useState<UserCommission[]>([]);
    const [rules, setRules] = useState<CommissionRule[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [commissionsData, rulesData] = await Promise.all([
                commissionsService.list({
                    startDate: filters?.startDate,
                    endDate: filters?.endDate,
                    userId: filters?.userId !== 'all' ? filters?.userId : undefined,
                }),
                commissionsService.listRules(),
            ]);
            setUserCommissions(commissionsData);
            setRules(rulesData);
        } catch {
            setUserCommissions([]);
            setRules([]);
            toast.error('Erro ao carregar comissões. Tente novamente.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters?.startDate, filters?.endDate, filters?.userId]);

    const upsertRule = async (paymentMethod: string, percentage: number) => {
        await commissionsService.upsertRule(paymentMethod, percentage);
        await fetchData();
    };

    return { userCommissions, rules, isLoading, upsertRule };
}
