import { useState, useEffect } from 'react';
import { PaymentLink } from '@/types';
import { paymentsService } from '@/features/payments/services/payments.service';
import { getPaymentLinks, setPaymentLinks } from '@/utils/storage';

export function usePayments(debtorId?: string) {
    const [paymentLinks, setPaymentLinksState] = useState<PaymentLink[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const loadFromStorage = () => {
        const all = getPaymentLinks();
        setPaymentLinksState(debtorId ? all.filter(l => l.debtorId === debtorId) : all);
    };

    const fetchPayments = async () => {
        setIsLoading(true);
        try {
            const data = await paymentsService.list(debtorId ? { debtorId } : undefined);
            setPaymentLinksState(data);
            setPaymentLinks(data);
        } catch {
            loadFromStorage();
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadFromStorage();
    }, [debtorId]);

    return { paymentLinks, isLoading, fetchPayments };
}