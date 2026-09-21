'use client';

import { Suspense } from 'react';
import { Customers } from '@/features/customers/components/Customers';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

function CustomersPageContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const currentUser = useAuthorizedUser('customers');

    if (!currentUser) return null;

    const customerId = searchParams.get('id');
    const view = searchParams.get('view');
    const negotiationId = searchParams.get('negotiationId');

    return (
        <Customers
            currentUser={currentUser}
            selectedCustomerId={customerId}
            openPaymentLinksForCustomer={view === 'links' ? customerId : null}
            paymentLinksNegotiationId={negotiationId}
            createNegotiationForCustomer={view === 'negotiation' ? customerId : null}
            onSelectCustomer={(id) => router.replace(id ? `/customers?id=${id}` : '/customers')}
            onOpenPaymentLinks={(id, negId) =>
                router.replace(negId ? `/customers?id=${id}&view=links&negotiationId=${negId}` : `/customers?id=${id}&view=links`)
            }
            onOpenCreateNegotiation={(id) => router.replace(`/customers?id=${id}&view=negotiation`)}
            onClearSelection={() => router.replace('/customers')}
        />
    );
}

export default function CustomersPage() {
    return (
        <Suspense fallback={null}>
            <CustomersPageContent />
        </Suspense>
    );
}
