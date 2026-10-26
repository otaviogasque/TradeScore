'use client';

import { useState, useEffect } from 'react';
import { User, PaymentMethod } from '@/types';
import { paymentMethodsService } from '@/features/payments/services/payment-methods.service';
import { canCreateInModule, canDeleteInModule, canEditInModule } from '@/lib/utils/permissions';
import { formatCurrency } from '@/lib/utils/formatters';
import { Plus, CheckCircle, XCircle, ChevronLeft, ChevronRight, Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { PaymentMethodModal, PaymentMethodPayload } from './PaymentMethodModal';
import { BankDetailsModal } from './BankDetailsModal';
import { PageShell, PageBar, TableFrame, TableColumn } from '@/components/layout/PageShell';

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

// Larguras explícitas porque o TableFrame usa table-fixed nas duas tabelas
// (cabeçalho e corpo) para elas alinharem. "Nome" fica sem width e absorve a sobra.
const PAYMENT_METHOD_COLUMNS: TableColumn[] = [
    { label: 'Habilitado', width: '140px' },
    { label: 'Nome' },
    { label: 'Max. de Parcelas', width: '130px' },
    { label: 'Valor Mínimo de Parcela', width: '160px' },
    { label: 'Tipo', width: '115px' },
    // 165px: a etiqueta 'Sem gateway' cabe. Antes eram 140px com o texto
    // 'Gateway não configurado', que media mais que a coluna e ia escrever por
    // cima de EDITAR/REMOVER.
    { label: 'Gateway', width: '190px' },
        // 215px: 'EDITAR' e 'REMOVER' são botões de TEXTO e somam ~186px. A 165px eles
    // não caíam na célula e, por estarem alinhados à direita, o excesso escorria
    // para a ESQUERDA — a etiqueta de gateway ficava com 'EDITAR' escrito em cima.
    // +40px para o botão de dados bancários (só o líder da Cobrança vê).
    { label: 'Ações', width: '255px', className: 'text-right' },
];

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
    const [bankMethod, setBankMethod] = useState<PaymentMethod | null>(null);
    // Mesma regra da API (bank-details.ts): líder ativo do setor Cobrança.
    const isCollectionsLead = !!currentUser.isSectorLead && (currentUser.department ?? '').toLowerCase().includes('cobrança');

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
            <PageBar className="flex flex-wrap items-center justify-between gap-4 mb-6">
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

            <TableFrame columns={PAYMENT_METHOD_COLUMNS} minWidth="1140px">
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
                                                <Badge variant="danger" title="Forma de cartão de crédito sem processador definido — não gera cobrança até que um seja escolhido em Editar.">Sem gateway</Badge>
                                            )
                                        ) : (
                                            <span className="text-text-secondary text-caption">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                                            {isCollectionsLead && (
                                                <button
                                                    onClick={() => setBankMethod(method)}
                                                    className="p-2 text-black hover:bg-light-200 rounded-sm transition-colors"
                                                    title="Dados bancários (só o líder da Cobrança)"
                                                    aria-label="Dados bancários"
                                                >
                                                    <Landmark className="w-4 h-4" />
                                                </button>
                                            )}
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
            </TableFrame>

            <PaymentMethodModal
                isOpen={showModal}
                editingMethod={editingMethod}
                onClose={() => setShowModal(false)}
                onSave={handleSave}
            />

            <BankDetailsModal
                method={bankMethod}
                onClose={() => setBankMethod(null)}
                onSaved={async () => {
                    setBankMethod(null);
                    setPaymentMethodsState(await paymentMethodsService.list());
                }}
            />
        </PageShell>
    );
}
