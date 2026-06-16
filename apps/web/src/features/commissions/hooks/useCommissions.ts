import { useState, useEffect } from 'react';
import { UserCommission, CommissionFilters } from '../types';
import { commissionsService } from '../services/commissions.service';

export function useCommissions(filters?: CommissionFilters) {
    const [userCommissions, setUserCommissions] = useState<UserCommission[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const fetchCommissions = async () => {
        setIsLoading(true);
        try {
            const data = await commissionsService.list({
                startDate: filters?.startDate,
                endDate: filters?.endDate,
                userId: filters?.userId !== 'all' ? filters?.userId : undefined,
            });
            setUserCommissions(data);
        } catch {
            setUserCommissions([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchCommissions();
    }, [filters?.startDate, filters?.endDate, filters?.userId]);

    const updateRate = async (userId: string, rate: number) => {
        await commissionsService.updateRate(userId, rate);
        await fetchCommissions();
    };

    return { userCommissions, isLoading, updateRate };
}
