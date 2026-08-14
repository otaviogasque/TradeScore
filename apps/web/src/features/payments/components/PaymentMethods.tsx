'use client';

import { useState, useEffect } from 'react';
import { User, PaymentMethod } from '@/types';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';
import { canCreateInModule, canDeleteInModule, canEditInModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Plus, CheckCircle, XCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { PaymentMethodModal, PaymentMethodPayload } from './PaymentMethodModal';
import { PageShell, PageBar, PageScrollCard } from '@/components/layout/PageShell';

interface PaymentMethodsProps {
    currentUser: User;
}

// Mesma tag de status, só com cores da paleta do design system
// (ver "01 — Cores"): ASAAS=azul, CIELO=laranja, PAYPAL=roxo.
const GATEWAY_VARIANTS: Record<'ASAAS' | 'CIELO' | 'PAYPAL', BadgeVariant> = {
    ASAAS: 'info',
    CIELO: 'warning',
    PAYPAL: 'purple',
};

const GATEWAY_LABELS: Record<'ASAAS' | 'CIELO' | 'PAYPAL', string> = {
    ASAAS: 'Asaas',
    CIELO: 'Cielo',
    PAYPAL: 'PayPal',
};

export function PaymentMethods({ currentUser }: PaymentMethodsProps) {
    const [paymentMethods, setPaymentMethodsState] = useState<PaymentMethod[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingMethod, setEditingMethod] = useState<PaymentMethod | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    const [loadError, setLoadError] = useState(false);

    useEffect(() => {
        paymentMethodsService.list().then((data: PaymentMethod[]) => {
            setPaymentMethodsState(data);
            setLoadError(false);
        }).catch(() => setLoadError(true));
    }, []);

    const handleCreate = () => {
        setEditingMethod(null);
        setShowModal(true);
    };

    const handleEdit = (method: PaymentMethod) => {
        setEditingMethod(method);
        setShowModal(true);
    };

    const handleSave = async (payload: PaymentMethodPayload) => {
        if (editingMethod) {
            await paymentMethodsService.update(editingMethod.id, payload);
        } else {
            await paymentMethodsService.create(payload);
        }
        const updated: PaymentMethod[] = await paymentMethodsService.list();
        setPaymentMethodsState(updated);
        setShowModal(false);
    };

    const handleRemove = async (method: PaymentMethod) => {
        if (!window.confirm(`Remover "${method.name}"? Esta ação não pode ser desfeita.`)) return;
        try {
            await paymentMethodsService.remove(method.id);
            const updated: PaymentMethod[] = await paymentMethodsService.list();
            setPaymentMethodsState(updated);
        } catch {
            toast.error('Erro ao remover a forma de pagamento. Tente novamente.');
        }
    };

    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = paymentMethods.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(paymentMethods.length / itemsPerPage);

    // Altura travada no viewport, scroll só dentro do card — ver PageShell.
    return (
        <PageShell>
            <PageBar className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-black text-heading-xl mb-2">Formas de Pagamento</h1>
                    <p className="text-text-secondary">Geração de links e métodos de pagamento</p>
                </div>
                {canCreateInModule(currentUser.role, 'payment_methods') && (
                    <Button variant="primary" size="md" icon={Plus} onClick={handleCreate}>
                        Nova Forma de Pagamento
                    </Button>
                )}
            </PageBar>

            {loadError && (
                <PageBar className="mb-4 px-4 py-3 rounded-sm bg-status-danger/10 border border-status-danger text-black text-body-md">
                    Não foi possível carregar as formas de pagamento. Recarregue a página e tente novamente.
                </PageBar>
            )}

            <PageBar className="mb-4 flex items-center justify-between">
                <p className="text-text-secondary">
                    Exibindo <span className="text-body-md-semi text-text-primary">{currentItems.length}</span> de{' '}
                    <span className="text-body-md-semi text-text-primary">{paymentMethods.length}</span> resultado(s)
                </p>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label className="text-text-secondary text-body-md">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                            className="px-3 py-1.5 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
                        >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                        </select>
                    </div>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                                disabled={currentPage === 1}
                                className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum: number;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (currentPage <= 3) {
                                    pageNum = i + 1;
                                } else if (currentPage >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = currentPage - 2 + i;
                                }
                                return (
                                    <button
                                        key={pageNum}
                                        onClick={() => setCurrentPage(pageNum)}
                                        className={`px-4 py-2 border-2 rounded-sm ${
                                            currentPage === pageNum
                                                ? 'bg-black text-white border-black'
                                                : 'border-light-400 hover:bg-light-200 text-text-primary'
                                        }`}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}
                            <button
                                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </PageBar>

            <PageScrollCard>
                    <table className="w-full text-body-md">
                        <thead>
                            <tr>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap">Habilitado</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap">Nome</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap">Max. de Parcelas</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap">Valor Mínimo de Parcela</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap">Tipo</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap">Gateway</th>
                                <th className="th-sticky px-6 py-3 text-right text-text-secondary text-label-bold uppercase tracking-wider whitespace-nowrap w-px">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-light-400">
                            {currentItems.map(method => (
                                <tr key={method.id} className="hover:bg-light-200">
                                    <td className="px-6 py-4">
                                        <Badge
                                            variant={method.enabled ? 'success' : 'default'}
                                            icon={method.enabled ? CheckCircle : XCircle}
                                        >
                                            {method.enabled ? 'Sim' : 'Não'}
                                        </Badge>
                                    </td>
                                    <td className="px-6 py-4 text-text-primary">{method.name}</td>
                                    <td className="px-6 py-4 text-text-primary">{method.maxInstallments}</td>
                                    <td className="px-6 py-4 text-text-primary">{formatCurrency(method.minInstallmentValue)}</td>
                                    <td className="px-6 py-4 text-text-primary">{method.type === 'manual' ? 'Manual' : 'Automático'}</td>
                                    <td className="px-6 py-4">
                                        {method.method === 'cartao_credito' ? (
                                            method.gateway && GATEWAY_VARIANTS[method.gateway] ? (
                                                <Badge variant={GATEWAY_VARIANTS[method.gateway]}>
                                                    {GATEWAY_LABELS[method.gateway]}
                                                </Badge>
                                            ) : (
                                                <Badge variant="danger">Gateway não configurado</Badge>
                                            )
                                        ) : (
                                            <span className="text-text-secondary text-caption">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                                            {canEditInModule(currentUser.role, 'payment_methods') && (
                                                <button
                                                    onClick={() => handleEdit(method)}
                                                    className="px-3 py-2 text-brand hover:bg-brand/10 rounded-sm uppercase text-body-md transition-colors"
                                                >
                                                    Editar
                                                </button>
                                            )}
                                            {canDeleteInModule(currentUser.role, 'payment_methods') && (
                                                <button
                                                    onClick={() => handleRemove(method)}
                                                    className="px-3 py-2 text-black hover:bg-light-200 rounded-sm uppercase text-body-md transition-colors"
                                                >
                                                    Remover
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
            </PageScrollCard>

            <PaymentMethodModal
                isOpen={showModal}
                editingMethod={editingMethod}
                onClose={() => setShowModal(false)}
                onSave={handleSave}
            />
        </PageShell>
    );
}
