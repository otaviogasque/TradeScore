'use client';

import { Negotiation, Customer } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Eye, Link, ChevronLeft, ChevronRight, Trash2, RotateCcw, Check, X as XIcon } from 'lucide-react';

interface NegotiationTableProps {
    negotiations: Negotiation[];
    customers: Customer[];
    currentPage: number;
    itemsPerPage: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (perPage: number) => void;
    onViewCustomer: (customerId: string) => void;
    onViewPaymentLinks?: (customerId: string, negotiationId: string) => void;
    // Uma tela em modo normal passa onDelete (mostra o ícone de lixeira); a tela de
    // negociações descartadas passa onRestore (mostra o ícone de restaurar) — nunca
    // os dois ao mesmo tempo.
    onDelete?: (negotiation: Negotiation) => void;
    onRestore?: (negotiation: Negotiation) => void;
    // Só passados pela aba "Aguardando aprovação de desconto" (MANAGER/DEV/ADMIN) —
    // ver Negotiations.tsx. Os botões só aparecem quando discountApprovalStatus=PENDING.
    onApproveDiscount?: (negotiation: Negotiation) => void;
    onRejectDiscount?: (negotiation: Negotiation) => void;
}

function getStatusInfo(status: string) {
    const statusMap: Record<string, { label: string; color: string }> = {
        pendente: { label: 'Pendente', color: 'bg-yellow-100 text-yellow-800' },
        em_andamento: { label: 'Em Andamento', color: 'bg-blue-100 text-blue-800' },
        acordado: { label: 'Acordado', color: 'bg-purple-100 text-purple-800' },
        cancelado: { label: 'Cancelado', color: 'bg-red-100 text-red-800' },
        concluido: { label: 'Concluído', color: 'bg-green-100 text-green-800' },
    };
    return statusMap[status] || { label: status, color: 'bg-gray-100 text-gray-800' };
}

function calculateValues(negotiation: Negotiation) {
    const valorOriginal = negotiation.originalAmount ?? 0;
    const proposedAmount = negotiation.proposedAmount ?? 0;
    const valorRecuperado = negotiation.amountRecovered || 0;
    const saldoRemanescente = negotiation.remainingBalance ?? (proposedAmount - valorRecuperado);
    const percentualPago = proposedAmount > 0
        ? (valorRecuperado / proposedAmount) * 100
        : 0;
    return { valorOriginal, valorRecuperado, saldoRemanescente, percentualPago };
}

export function NegotiationTable({
    negotiations,
    customers,
    currentPage,
    itemsPerPage,
    onPageChange,
    onItemsPerPageChange,
    onViewCustomer,
    onViewPaymentLinks,
    onDelete,
    onRestore,
    onApproveDiscount,
    onRejectDiscount,
}: NegotiationTableProps) {
    const totalPages = Math.ceil(negotiations.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const currentNegotiations = negotiations.slice(startIndex, startIndex + itemsPerPage);

    return (
        <>
            <div className="mb-4 flex items-center justify-between">
                <p className="text-gray-600">
                    Exibindo <span className="font-semibold text-gray-900">{currentNegotiations.length}</span> de{' '}
                    <span className="font-semibold text-gray-900">{negotiations.length}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2">
                    <label className="text-gray-600 text-sm">Itens por página:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => { onItemsPerPageChange(Number(e.target.value)); onPageChange(1); }}
                        className="px-3 py-1.5 border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
                    >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                    </select>
                </div>
            </div>

            <div className="bg-white rounded-lg shadow overflow-hidden mb-6">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-white border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Data</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Cliente</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Valor da Negociação</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Recuperado</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider">Restante</th>
                                <th className="px-6 py-3 text-left text-gray-700 text-xs uppercase tracking-wider min-w-[120px]">Progresso</th>
                                <th className="px-6 py-3 text-center text-gray-700 text-xs uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {currentNegotiations.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-6 py-8 text-center text-gray-500">
                                        Nenhuma negociação encontrada
                                    </td>
                                </tr>
                            ) : (
                                currentNegotiations.map((negotiation) => {
                                    const customer = customers.find(c => c.id === negotiation.customerId);
                                    const statusInfo = getStatusInfo(negotiation.status);
                                    const values = calculateValues(negotiation);
                                    return (
                                        <tr key={negotiation.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4">
                                                <span className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-sm ${statusInfo.color}`}>
                                                    {statusInfo.label}
                                                </span>
                                                {negotiation.discountApprovalStatus === 'PENDING' && (
                                                    <span className="block mt-1 whitespace-nowrap px-2 py-0.5 rounded-full text-xs bg-orange-100 text-orange-800 w-fit">
                                                        Desconto pendente
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">{formatDate(negotiation.createdAt)}</td>
                                            <td className="px-6 py-4">
                                                <p className="text-gray-900">{customer?.name || 'N/A'}</p>
                                                <p className="text-gray-500 text-xs">{customer?.email || ''}</p>
                                            </td>
                                            <td className="px-6 py-4 text-gray-900">{formatCurrency(values.valorOriginal)}</td>
                                            <td className="px-6 py-4 text-green-600">{formatCurrency(values.valorRecuperado)}</td>
                                            <td className="px-6 py-4 text-gray-900">{formatCurrency(values.saldoRemanescente)}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                                                        <div
                                                            className="bg-blue-600 h-full transition-all"
                                                            style={{ width: `${Math.min(values.percentualPago, 100)}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-xs text-gray-600 min-w-[45px]">
                                                        {values.percentualPago.toFixed(1)}%
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => onViewCustomer(negotiation.customerId)}
                                                        className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                                        title="Ver Perfil"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    {onViewPaymentLinks && (
                                                        <button
                                                            onClick={() => onViewPaymentLinks(negotiation.customerId, negotiation.id)}
                                                            className="p-2 text-[#0066ff] hover:bg-blue-50 rounded-lg"
                                                            title="Ver Links"
                                                        >
                                                            <Link className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {onDelete && (
                                                        <button
                                                            onClick={() => onDelete(negotiation)}
                                                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                                                            title="Descartar negociação"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {onRestore && (
                                                        <button
                                                            onClick={() => onRestore(negotiation)}
                                                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                                                            title="Restaurar negociação"
                                                        >
                                                            <RotateCcw className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {negotiation.discountApprovalStatus === 'PENDING' && onApproveDiscount && (
                                                        <button
                                                            onClick={() => onApproveDiscount(negotiation)}
                                                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                                                            title="Aprovar desconto"
                                                        >
                                                            <Check className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {negotiation.discountApprovalStatus === 'PENDING' && onRejectDiscount && (
                                                        <button
                                                            onClick={() => onRejectDiscount(negotiation)}
                                                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                                                            title="Rejeitar desconto"
                                                        >
                                                            <XIcon className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mb-6">
                    <button
                        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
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
                                onClick={() => onPageChange(pageNum)}
                                className={`px-4 py-2 border rounded-md ${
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
                        className="p-2 border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </>
    );
}
