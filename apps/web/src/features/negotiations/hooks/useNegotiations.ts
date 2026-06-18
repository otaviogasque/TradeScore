import { useState } from 'react';
import { Negotiation } from '@/types';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { setNegotiations } from '@/lib/utils/storage';

export function useNegotiations(debtorId?: string) {
    const [negotiations, setNegotiationsState] = useState<Negotiation[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchNegotiations = async () => {
        setIsLoading(true);
        try {
            const data = await negotiationsService.list(debtorId ? { debtorId } : undefined);
            setNegotiationsState(data);
            setNegotiations(data);
        } catch {
            // silently fail — keep empty state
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

    return { negotiations, isLoading, fetchNegotiations, createNegotiation, updateNegotiation };
}
