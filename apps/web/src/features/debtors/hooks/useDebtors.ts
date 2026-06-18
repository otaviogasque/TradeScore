import { useState } from 'react';
import { Debtor } from '@/types';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { setDebtors } from '@/lib/utils/storage';

export function useDebtors() {
    const [debtors, setDebtorsState] = useState<Debtor[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchDebtors = async (params?: { status?: string; search?: string }) => {
        setIsLoading(true);
        try {
            const data = await debtorsService.list(params);
            setDebtorsState(data);
            setDebtors(data);
        } catch {
            setError('Erro ao carregar devedores');
        } finally {
            setIsLoading(false);
        }
    };

    const createDebtor = async (data: any) => {
        const newDebtor = await debtorsService.create(data);
        await fetchDebtors();
        return newDebtor;
    };

    const updateDebtor = async (id: string, data: any) => {
        const updated = await debtorsService.update(id, data);
        await fetchDebtors();
        return updated;
    };

    return { debtors, isLoading, error, fetchDebtors, createDebtor, updateDebtor };
}
