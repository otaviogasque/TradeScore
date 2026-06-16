import { useState, useEffect } from 'react';
import { Receipt } from '../types';
import { receiptsService } from '../services/receipts.service';

export function useReceipts(params?: { negotiationId?: string; status?: string }) {
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    const fetchReceipts = async () => {
        setIsLoading(true);
        try {
            const data = await receiptsService.list(params);
            setReceipts(data);
        } catch {
            setReceipts([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchReceipts();
    }, [params?.negotiationId, params?.status]);

    const updateStatus = async (id: string, status: string) => {
        setUpdatingId(id);
        try {
            await receiptsService.updateStatus(id, status);
            await fetchReceipts();
        } finally {
            setUpdatingId(null);
        }
    };

    return { receipts, isLoading, updatingId, updateStatus, refetch: fetchReceipts };
}
