import { useState, useEffect } from 'react';
import { Debtor } from '@/types';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { getDebtors, setDebtors } from '@/utils/storage';

export function useDebtors() {
    const [debtors, setDebtorsState] = useState<Debtor[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadFromStorage = () => {
        setDebtorsState(getDebtors());
    };

    const fetchDebtors = async (params?: { status?: string; search?: string }) => {
        setIsLoading(true);
        try {
            const data = await debtorsService.list(params);
            setDebtorsState(data);
            setDebtors(data);
        } catch (err) {
            // fallback para localStorage
            loadFromStorage();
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

    useEffect(() => {
        loadFromStorage();
    }, []);

    return { debtors, isLoading, error, fetchDebtors, createDebtor, updateDebtor, loadFromStorage };
}