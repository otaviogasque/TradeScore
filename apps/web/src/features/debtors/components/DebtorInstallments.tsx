'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Installment } from '@/features/debtors/types/debtor.types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { InstallmentStats } from '@/features/debtors/hooks/useDebtorDetail';

interface DebtorInstallmentsProps {
    installments: Installment[];
    installmentStats: InstallmentStats;
    currentDebt: number;
}

function getStatusBadge(status: string) {
    const colors: Record<string, string> = {
        pendente: 'bg-yellow-100 text-yellow-800',
        pago: 'bg-green-100 text-green-800',
        atrasado: 'bg-red-100 text-red-800',
        cancelado: 'bg-gray-100 text-gray-800',
    };
    const labels: Record<string, string> = {
        pendente: 'Pendente', pago: 'Pago', atrasado: 'Atrasado', cancelado: 'Cancelado',
    };
    return (
        <span className={`px-2 py-1 rounded-full text-xs ${colors[status] || 'bg-gray-100 text-gray-800'}`}>
            {labels[status] || status}
        </span>
    );
}

export function DebtorInstallments({ installments, installmentStats, currentDebt }: DebtorInstallmentsProps) {
    const [showSection, setShowSection] = useState(false);

    if (!installments || installments.length === 0) return null;

    return (
        <div className="bg-white rounded-lg shadow mb-6">
            <button
                onClick={() => setShowSection(!showSection)}
                className="w-full p-6 flex items-center justify-between hover:bg-gray-50"
            >
                <h2 className="text-gray-900">Histórico de Parcelas Originais</h2>
                {showSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>

            {showSection && (
                <div className="px-6 pb-6">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Status</th>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Data Vencimento</th>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Nº Parcela</th>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Base</th>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Juros</th>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Multa</th>
                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {installments.map(installment => (
                                    <tr key={installment.id} className="hover:bg-gray-50">
                                        <td className="px-4 py-3">{getStatusBadge(installment.status)}</td>
                                        <td className="px-4 py-3 text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</td>
                                        <td className="px-4 py-3 text-gray-900">{installment.numero}/{installment.total}</td>
                                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valorBase)}</td>
                                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.juros)}</td>
                                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.multa)}</td>
                                        <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valor)}</td>
                                    </tr>
                                ))}
                                <tr className="bg-gray-50 font-semibold">
                                    <td colSpan={3} className="px-4 py-3 text-gray-900">Total</td>
                                    <td className="px-4 py-3 text-gray-900">{formatCurrency(installmentStats.totalOriginal)}</td>
                                    <td className="px-4 py-3 text-gray-900">{formatCurrency(installmentStats.totalFees)}</td>
                                    <td className="px-4 py-3 text-gray-900">{formatCurrency(installmentStats.totalFines)}</td>
                                    <td className="px-4 py-3 text-gray-900">{formatCurrency(currentDebt)}</td>
                                </tr>
                                <tr className="bg-blue-50">
                                    <td colSpan={6} className="px-4 py-3 text-gray-700">Valor Pago</td>
                                    <td className="px-4 py-3 text-green-600">{formatCurrency(installmentStats.totalPaid)}</td>
                                </tr>
                                <tr className="bg-yellow-50">
                                    <td colSpan={6} className="px-4 py-3 text-gray-700">Valor a Pagar</td>
                                    <td className="px-4 py-3 text-yellow-600">{formatCurrency(installmentStats.totalPending)}</td>
                                </tr>
                                <tr className="bg-red-50">
                                    <td colSpan={6} className="px-4 py-3 text-gray-700">Valor Vencido</td>
                                    <td className="px-4 py-3 text-red-600">{formatCurrency(installmentStats.totalOverdue)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
