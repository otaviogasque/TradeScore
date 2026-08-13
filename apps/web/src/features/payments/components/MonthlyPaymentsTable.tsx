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

    return (
        <>
            <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="text-gray-600 text-sm">
                    Exibindo <span className="font-semibold text-gray-900">{currentPayments.length}</span> de{' '}
                    <span className="font-semibold text-gray-900">{payments.length}</span> resultado(s)
                </p>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto">
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <label className="text-gray-600 text-sm whitespace-nowrap">Itens por página:</label>
                        <select
                            value={itemsPerPage}
                            onChange={(e) => { onItemsPerPageChange(Number(e.target.value)); onPageChange(1); }}
                            className="px-3 py-1.5 border-2 border-gray-300 rounded-lg bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-sm"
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
                                className="p-2 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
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
                                        className={`px-3 py-1.5 md:px-4 md:py-2 border rounded-md text-sm ${
                                            currentPage === pageNum
                                                ? 'bg-[#0066ff] text-white border-[#0066ff]'
                                                : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                                        }`}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}
                            <button
                                onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 border-2 border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-4 h-4 md:w-5 md:h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Data de Vencimento</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Aluno</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Atendente</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Valor</th>
                                <th className="px-6 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Forma de Pagamento</th>
                                <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Negociação</th>
                                <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Link</th>
                                <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Comprovante</th>
                                {canManage && <th className="px-6 py-3 text-center text-[#808080] text-[10px] font-bold uppercase tracking-wider">Confirmar</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {currentPayments.length === 0 ? (
                                <tr>
                                    <td colSpan={canManage ? 10 : 9} className="px-6 py-12 text-center text-gray-500">
                                        <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p>Nenhum pagamento encontrado para {emptyStateLabel}</p>
                                        <p className="text-sm mt-2">Selecione outro mês ou crie novos links de pagamento</p>
                                    </td>
                                </tr>
                            ) : (
                                currentPayments.map((payment) => {
                                    const statusBadge = getStatusBadge(payment.status);
                                    return (
                                        <tr key={payment.id} className="hover:bg-gray-50 transition-colors">
                                            <td className="px-6 py-4">
                                                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">{formatDate(payment.dueDate)}</td>
                                            <td className="px-6 py-4 text-gray-900">{payment.customerName}</td>
                                            <td className="px-6 py-4 text-gray-600">{payment.attendantName}</td>
                                            <td className="px-6 py-4 text-gray-900 font-semibold">{formatCurrency(payment.value)}</td>
                                            <td className="px-6 py-4 text-gray-600">{payment.paymentMethod || '—'}</td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => onViewNegotiation(payment.customerId)}
                                                    className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center justify-center"
                                                    title="Ver negociação"
                                                >
                                                    <DollarSign className="w-4 h-4" />
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => onViewLink(payment.linkId)}
                                                    className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center justify-center"
                                                    title="Abrir link de pagamento"
                                                >
                                                    <LinkIcon className="w-4 h-4" />
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button
                                                    onClick={() => onViewReceipt(payment.negotiationId, payment.customerName)}
                                                    className={`p-2 rounded-lg transition-colors inline-flex items-center justify-center ${
                                                        payment.hasReceipt
                                                            ? 'text-green-600 hover:bg-green-50'
                                                            : 'text-[#0066ff] hover:bg-blue-50'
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
                                                            className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                                            title="Confirmar pagamento recebido"
                                                        >
                                                            <CheckCircle2 className="w-4 h-4" />
                                                        </button>
                                                    ) : (
                                                        <span className="text-emerald-600 inline-flex items-center justify-center p-2" title="Pagamento confirmado">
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
        </>
    );
}
