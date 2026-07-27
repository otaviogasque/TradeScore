'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Installment } from '@/features/customers/types/customer.types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { InstallmentStats } from '@/features/customers/hooks/useCustomerDetail';

interface CustomerInstallmentsProps {
    installments: Installment[];
    installmentStats: InstallmentStats;
}

function getStatusBadge(status: string) {
    const colors: Record<string, string> = {
        PENDING: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]',
        PAID: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
        OVERDUE: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]',
        RENEGOTIATED: 'bg-[#2979ff]/10 text-[#2979ff] border border-[#2979ff]',
        CANCELLED: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]',
    };
    const labels: Record<string, string> = {
        PENDING: 'Pendente', PAID: 'Pago', OVERDUE: 'Atrasado', RENEGOTIATED: 'Renegociado', CANCELLED: 'Cancelado',
    };
    return (
        <span className={`whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${colors[status] || 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]'}`}>
            {labels[status] || status}
        </span>
    );
}

export function CustomerInstallments({ installments, installmentStats }: CustomerInstallmentsProps) {
    const [showSection, setShowSection] = useState(false);

    if (!installments || installments.length === 0) return null;

    // Total em Aberto = tudo que ainda não foi pago (pendente + vencido) menos o
    // que já foi pago — derivado das mesmas linhas exibidas na tabela.
    const totalEmAberto =
        installmentStats.totalPending + installmentStats.totalOverdue - installmentStats.totalPaid;

    return (
        <div className="bg-white rounded-lg border-2 border-gray-300 mb-6">
            <button
                onClick={() => setShowSection(!showSection)}
                className="w-full p-6 flex items-center justify-between hover:bg-gray-50"
            >
                <h2 className="text-gray-900">Histórico de Parcelas</h2>
                {showSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>

            {showSection && (
                <div className="px-6 pb-6">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-white border-b border-gray-200">
                                <tr>
                                    <th className="px-4 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                    <th className="px-4 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Data Vencimento</th>
                                    <th className="px-4 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Nº Parcela</th>
                                    <th className="px-4 py-3 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Valor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {installments.map(installment => (
                                    <tr key={installment.id} className="hover:bg-gray-50">
                                        <td className="px-4 py-3">{getStatusBadge(installment.status)}</td>
                                        <td className="px-4 py-3 text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</td>
                                        <td className="px-4 py-3 text-gray-900">{installment.sequenceNumber || '—'}</td>
                                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.amount)}</td>
                                    </tr>
                                ))}
                                <tr className="bg-blue-50">
                                    <td colSpan={3} className="px-4 py-3 text-gray-700">Valor Pago</td>
                                    <td className="px-4 py-3 text-green-600">{formatCurrency(installmentStats.totalPaid)}</td>
                                </tr>
                                <tr className="bg-yellow-50">
                                    <td colSpan={3} className="px-4 py-3 text-gray-700">Valor a Pagar</td>
                                    <td className="px-4 py-3 text-yellow-600">{formatCurrency(installmentStats.totalPending)}</td>
                                </tr>
                                <tr className="bg-red-50">
                                    <td colSpan={3} className="px-4 py-3 text-gray-700">Valor Vencido</td>
                                    <td className="px-4 py-3 text-red-600">{formatCurrency(installmentStats.totalOverdue)}</td>
                                </tr>
                                <tr className="bg-gray-50 font-semibold">
                                    <td colSpan={3} className="px-4 py-3 text-gray-900">Total em Aberto</td>
                                    <td className="px-4 py-3 text-gray-900">{formatCurrency(totalEmAberto)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
