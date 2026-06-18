import { useState } from 'react';
import { PaymentLink } from '@/types';
import { paymentsService } from '@/features/payments/services/payments.service';
import { setPaymentLinks } from '@/lib/utils/storage';

export function usePayments(debtorId?: string) {
    const [paymentLinks, setPaymentLinksState] = useState<PaymentLink[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchPayments = async () => {
        setIsLoading(true);
        try {
            const data = await paymentsService.list(debtorId ? { debtorId } : undefined);
            setPaymentLinksState(data);
            setPaymentLinks(data);
        } catch {
            // silently fail — keep empty state
        } finally {
            setIsLoading(false);
        }
    };

    return { paymentLinks, isLoading, fetchPayments };
}
