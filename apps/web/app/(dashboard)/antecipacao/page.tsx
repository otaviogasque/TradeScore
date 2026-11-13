'use client';

import { Suspense } from 'react';
import { Customers } from '@/features/customers/components/Customers';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthorizedUser } from '@/features/auth/hooks/useAuthorizedUser';

/**
 * Antecipação: alunos Em dia ou com renegociação em aberto, para adiantar
 * parcelas a vencer. É a mesma tela da Gestão de Inadimplentes (/customers) no
 * modo `antecipacao` — lista, filtros e detalhe iguais — com a URL própria para
 * o "Voltar" e os links continuarem nesta tela. Mesma permissão de /customers.
 */
function AntecipacaoPageContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const currentUser = useAuthorizedUser('customers');

    if (!currentUser) return null;

    const customerId = searchParams.get('id');
    const view = searchParams.get('view');
    const negotiationId = searchParams.get('negotiationId');

    return (
        <Customers
            variant="antecipacao"
            currentUser={currentUser}
            selectedCustomerId={customerId}
            openPaymentLinksForCustomer={view === 'links' ? customerId : null}
            paymentLinksNegotiationId={negotiationId}
            createNegotiationForCustomer={view === 'negotiation' ? customerId : null}
            onSelectCustomer={(id) => router.replace(id ? `/antecipacao?id=${id}` : '/antecipacao')}
            onOpenPaymentLinks={(id, negId) =>
                router.replace(negId ? `/antecipacao?id=${id}&view=links&negotiationId=${negId}` : `/antecipacao?id=${id}&view=links`)
            }
            onOpenCreateNegotiation={(id) => router.replace(`/antecipacao?id=${id}&view=negotiation`)}
            onClearSelection={() => router.replace('/antecipacao')}
        />
    );
}

export default function AntecipacaoPage() {
    return (
        <Suspense fallback={null}>
            <AntecipacaoPageContent />
        </Suspense>
    );
}
