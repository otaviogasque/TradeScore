'use client';

import { Calendar, DollarSign, FileText, Link as LinkIcon, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Badge } from '@/components/ui/Badge';

export interface PaymentData {
    id: string;
    status: 'pendente' | 'pago' | 'expirado' | 'cancelado';
    dueDate: string;
    customerName: string;
    attendantName: string;
    value: number;
    negotiationId: string;
    linkId: string;
    hasReceipt: boolean;
    customerId: string;
    paymentMethod: string | null;
}

interface MonthlyPaymentsTableProps {
    payments: PaymentData[];
    currentPage: number;
    itemsPerPage: number;
    emptyStateLabel: string;
    canManage: boolean;
    confirmingId: string | null;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (perPage: number) => void;
    onViewNegotiation: (customerId: string) => void;
    onViewLink: (linkId: string) => void;
    onViewReceipt: (negotiationId: string, customerName: string) => void;
    onConfirmPayment: (payment: PaymentData) => void;
}

function getStatusBadge(status: string) {
    switch (status) {
        case 'pago':
            return { variant: 'success' as const, label: 'Pago' };
        case 'pendente':
            return { variant: 'warning' as const, label: 'Pendente' };
        case 'cancelado':
            return { variant: 'danger' as const, label: 'Cancelado' };
        default:
            return { variant: 'default' as const, label: 'Expirado' };
    }
}

export function MonthlyPaymentsTable({
    payments,
    currentPage,
    itemsPerPage,
    emptyStateLabel,
    canManage,
    confirmingId,
    onPageChange,
    onItemsPerPageChange,
    onViewNegotiation,
    onViewLink,
    onViewReceipt,
    onConfirmPayment,
}: MonthlyPaymentsTableProps) {
    const totalPages = Math.ceil(payments.length / itemsPerPage);
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentPayments = payments.slice(indexOfFirstItem, indexOfLastItem);

    // h-full flex flex-col: o pai entrega este componente num flex item
    // `flex-1 min-h-0`. Só a tabela rola. Ver PageShell.
    return (
        <div className="h-full flex flex-col">
            <div className="shrink-0 mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-text-secondary text-body-md">
                    Exibindo <span className="text-body-md-semi text-text-primary">{currentPayments.length}</span> de{' '}
                    <span className="text-body-md-semi text-text-primary">{payments.length}</span> resultado(s)
                </p>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto">
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <label className="text-text-secondary text-body-md whitespace-nowrap">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => { onItemsPerPageChange(Number(e.target.value)); onPageChange(1); }}
                            className="px-3 py-1.5 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-body-md"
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
                                onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                                disabled={currentPage === 1}
                                className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft className="w-4 h-4 md:w-5 md:h-5" />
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
                                        onClick={() => onPageChange(pageNum)}
                                        className={`px-3 py-1.5 md:px-4 md:py-2 border rounded-sm text-body-md ${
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
                                onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-4 h-4 md:w-5 md:h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col bg-white rounded-sm border-2 border-light-400 overflow-hidden">
                <div className="flex-1 min-h-0 overflow-auto">
                    <table className="w-full">
                        <thead>
                            <tr>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Data de Vencimento</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Aluno</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Atendente</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor</th>
                                <th className="th-sticky px-6 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Forma de Pagamento</th>
                                <th className="th-sticky px-6 py-3 text-center text-text-secondary text-label-bold uppercase tracking-wider">Negociação</th>
                                <th className="th-sticky px-6 py-3 text-center text-text-secondary text-label-bold uppercase tracking-wider">Link</th>
                                <th className="th-sticky px-6 py-3 text-center text-text-secondary text-label-bold uppercase tracking-wider">Comprovante</th>
                                {canManage && <th className="th-sticky px-6 py-3 text-center text-text-secondary text-label-bold uppercase tracking-wider">Confirmar</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-light-400">
                            {currentPayments.length === 0 ? (
                                <tr>
                                    <td colSpan={canManage ? 10 : 9} className="px-6 py-12 text-center text-text-secondary">
                                        <Calendar className="w-12 h-12 text-text-secondary mx-auto mb-3" />
                                        <p>Nenhum pagamento encontrado para {emptyStateLabel}</p>
                                        <p className="text-body-md mt-2">Selecione outro mês ou crie novos links de pagamento</p>
                                    </td>
                                </tr>
                            ) : (
                                currentPayments.map((payment) => {
                                    const statusBadge = getStatusBadge(payment.status);
                                    return (
                                        <tr key={payment.id} className="hover:bg-light-200 transition-colors">
                                            <td className="px-6 py-4">
                                                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                                            </td>
                                            <td className="px-6 py-4 text-text-primary">{formatDate(payment.dueDate)}</td>
                                            <td className="px-6 py-4 text-text-primary">{payment.customerName}</td>
                                            <td className="px-6 py-4 text-text-secondary">{payment.attendantName}</td>
                                            <td className="px-6 py-4 text-text-primary text-body-md-semi">{formatCurrency(payment.value)}</td>
                                            <td className="px-6 py-4 text-text-secondary">{payment.paymentMethod || '—'}</td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => onViewNegotiation(payment.customerId)}
                                                    className="p-2 text-brand hover:bg-brand/10 rounded-sm transition-colors inline-flex items-center justify-center"
                                                    title="Ver negociação"
                                                >
                                                    <DollarSign className="w-4 h-4" />
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => onViewLink(payment.linkId)}
                                                    className="p-2 text-brand hover:bg-brand/10 rounded-sm transition-colors inline-flex items-center justify-center"
                                                    title="Abrir link de pagamento"
                                                >
                                                    <LinkIcon className="w-4 h-4" />
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => onViewReceipt(payment.negotiationId, payment.customerName)}
                                                    className={`p-2 rounded-sm transition-colors inline-flex items-center justify-center ${
                                                        payment.hasReceipt
                                                            ? 'text-black hover:bg-light-200'
                                                            : 'text-brand hover:bg-brand/10'
                                                    }`}
                                                    title={payment.hasReceipt ? 'Ver/gerenciar comprovantes' : 'Enviar comprovante'}
                                                >
                                                    <FileText className="w-4 h-4" />
                                                </button>
                                            </td>
                                            {canManage && (
                                                <td className="px-6 py-4 text-center">
                                                    {payment.status !== 'pago' ? (
                                                        <button
                                                            onClick={() => onConfirmPayment(payment)}
                                                            disabled={confirmingId === payment.id}
                                                            className="p-2 text-black hover:bg-light-200 rounded-sm transition-colors inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                                            title="Confirmar pagamento recebido"
                                                        >
                                                            <CheckCircle2 className="w-4 h-4" />
                                                        </button>
                                                    ) : (
                                                        <span className="text-status-green inline-flex items-center justify-center p-2" title="Pagamento confirmado">
                                                            <CheckCircle2 className="w-4 h-4" />
                                                        </span>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
