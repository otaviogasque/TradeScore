import { useState } from 'react';
import { Debtor } from '@/features/debtors/types/debtor.types';
import { User } from '@/features/users/types/user.types';
import { debtorsService } from '@/features/debtors/services/debtors.service';
import { usersService } from '@/features/users/services/users.service';

export function useDebtors() {
    const [debtors, setDebtorsState] = useState<Debtor[]>([]);
    const [sellers, setSellers] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadData = async () => {
        setIsLoading(true);
        const [debtorResult, userResult] = await Promise.allSettled([
            debtorsService.list(),
            usersService.listAll(),
        ]);
        if (debtorResult.status === 'fulfilled') setDebtorsState(debtorResult.value);
        else setError('Erro ao carregar dados');
        if (userResult.status === 'fulfilled') setSellers(userResult.value);
        setIsLoading(false);
    };

    const refreshDebtors = async () => {
        try {
            const data = await debtorsService.list();
            setDebtorsState(data);
        } catch {
            setError('Erro ao atualizar lista');
        }
    };

    const createDebtor = async (data: any) => {
        const newDebtor = await debtorsService.create(data);
        await refreshDebtors();
        return newDebtor;
    };

    const updateDebtor = async (id: string, data: any) => {
        const updated = await debtorsService.update(id, data);
        await refreshDebtors();
        return updated;
    };

    return { debtors, sellers, isLoading, error, loadData, refreshDebtors, createDebtor, updateDebtor };
}
