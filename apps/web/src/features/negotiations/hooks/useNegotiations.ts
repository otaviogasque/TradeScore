import { useState, useEffect } from 'react';
import { Negotiation } from '@/types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { getNegotiations, setNegotiations } from '@/utils/storage';

export function useNegotiations(debtorId?: string) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const loadFromStorage = () => {
        const all = getNegotiations();
        setNegotiationsState(debtorId ? all.filter(n => n.debtorId === debtorId) : all);
    };

    const fetchNegotiations = async () => {
        setIsLoading(true);
        try {
            const data = await negotiationsService.list(debtorId ? { debtorId } : undefined);
            setNegotiationsState(data);
            setNegotiations(data);
        } catch {
            loadFromStorage();
        } finally {
            setIsLoading(false);
        }
    };

    const createNegotiation = async (data: any) => {
        const newNeg = await negotiationsService.create(data);
        await fetchNegotiations();
        return newNeg;
    };

    const updateNegotiation = async (id: string, data: any) => {
        const updated = await negotiationsService.update(id, data);
        await fetchNegotiations();
        return updated;
    };

    useEffect(() => {
        loadFromStorage();
    }, [debtorId]);

    return { negotiations, isLoading, fetchNegotiations, createNegotiation, updateNegotiation };
}