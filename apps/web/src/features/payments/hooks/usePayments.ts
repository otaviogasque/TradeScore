import { useState } from 'react';
import { PaymentLink } from '@/types';
import { paymentsService } from '@/features/payments/services/payments.service';

export function usePayments(negotiationId?: string) {
    const [paymentLinks, setPaymentLinksState] = useState<PaymentLink[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchPayments = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await paymentsService.list(negotiationId ? { negotiationId } : undefined);
            setPaymentLinksState(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar pagamentos');
        } finally {
            setIsLoading(false);
        }
    };

    return { paymentLinks, isLoading, error, fetchPayments };
}
