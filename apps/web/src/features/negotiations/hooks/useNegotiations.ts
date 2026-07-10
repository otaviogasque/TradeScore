import { useState } from 'react';
import { Negotiation } from '@/types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';

export function useNegotiations(customerId?: string) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchNegotiations = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await negotiationsService.list(customerId ? { customerId } : undefined);
            setNegotiationsState(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar negociações');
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

    return { negotiations, isLoading, error, fetchNegotiations, createNegotiation, updateNegotiation };
}
