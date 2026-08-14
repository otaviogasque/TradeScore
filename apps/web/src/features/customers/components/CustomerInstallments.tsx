'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Installment } from '@/features/customers/types/customer.types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { InstallmentStats } from '@/features/customers/hooks/useCustomerDetail';

interface CustomerInstallmentsProps {
    installments: Installment[];
    installmentStats: InstallmentStats;
}

function getStatusBadge(status: string) {
    const variants: Record<string, BadgeVariant> = {
        PENDING: 'warning',
        PAID: 'success',
        OVERDUE: 'danger',
        RENEGOTIATED: 'info',
        CANCELLED: 'default',
    };
    const labels: Record<string, string> = {
        PENDING: 'Pendente', PAID: 'Pago', OVERDUE: 'Atrasado', RENEGOTIATED: 'Renegociado', CANCELLED: 'Cancelado',
    };
    return <Badge variant={variants[status] ?? 'default'}>{labels[status] || status}</Badge>;
}

export function CustomerInstallments({ installments, installmentStats }: CustomerInstallmentsProps) {
    const [showSection, setShowSection] = useState(false);

    if (!installments || installments.length === 0) return null;

    // Total em Aberto = tudo que ainda não foi pago (pendente + vencido) menos o
    // que já foi pago — derivado das mesmas linhas exibidas na tabela.
    const totalEmAberto =
        installmentStats.totalPending + installmentStats.totalOverdue - installmentStats.totalPaid;

    return (
        <div className="bg-white rounded-sm border-2 border-light-400 mb-6">
            <button
                onClick={() => setShowSection(!showSection)}
                className="w-full p-6 flex items-center justify-between hover:bg-light-200"
            >
                <h2 className="text-text-primary">Histórico de Parcelas</h2>
                {showSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>

            {showSection && (
                <div className="px-6 pb-6">
                    <div className="overflow-x-auto">
                        <table className="w-full text-body-md">
                            <thead className="bg-white border-b border-light-400">
                                <tr>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Data Vencimento</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Nº Parcela</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-400">
                                {installments.map(installment => (
                                    <tr key={installment.id} className="hover:bg-light-200">
                                        <td className="px-4 py-3">{getStatusBadge(installment.status)}</td>
                                        <td className="px-4 py-3 text-text-primary">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</td>
                                        <td className="px-4 py-3 text-text-primary">{installment.sequenceNumber || '—'}</td>
                                        <td className="px-4 py-3 text-text-primary">{formatCurrency(installment.amount)}</td>
                                    </tr>
                                ))}
                                <tr className="bg-brand/10">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Valor Pago</td>
                                    <td className="px-4 py-3 text-status-green">{formatCurrency(installmentStats.totalPaid)}</td>
                                </tr>
                                <tr className="bg-status-orange/10">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Valor a Pagar</td>
                                    <td className="px-4 py-3 text-status-orange">{formatCurrency(installmentStats.totalPending)}</td>
                                </tr>
                                <tr className="bg-status-red/10">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Valor Vencido</td>
                                    <td className="px-4 py-3 text-status-red">{formatCurrency(installmentStats.totalOverdue)}</td>
                                </tr>
                                <tr className="bg-light-200 text-body-md-semi">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Total em Aberto</td>
                                    <td className="px-4 py-3 text-text-primary">{formatCurrency(totalEmAberto)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
