'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Link as LinkIcon, Upload, Eye, Plus, CheckCircle } from 'lucide-react';
import { Debtor, Negotiation, NegotiationInstallment, Receipt } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface DebtorNegotiationsProps {
    debtor: Debtor;
    negotiations: Negotiation[];
    localReceipts: Receipt[];
    onCreateNegotiation: () => void;
    onShowPaymentLinks: () => void;
    onUploadReceipt: (installment: NegotiationInstallment, negotiationId: string) => void;
    onViewReceipt: (receiptId: string) => void;
    onManualApproval: (installment: NegotiationInstallment, negotiationId: string) => void;
    lockedByOther?: boolean;
    lockedByName?: string | null;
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

function getNegotiationStatusLabel(status: string) {
    const labels: Record<string, string> = {
        rascunho: 'Rascunho',
        em_negociacao: 'Em Negociação',
        acordado: 'Parcialmente Pago',
        falhado: 'Falhado',
        concluido: 'Negociado',
    };
    return labels[status] || (status.charAt(0).toUpperCase() + status.slice(1));
}

function getNegotiationStatusColor(status: string) {
    if (status === 'concluido') return 'bg-green-100 text-green-800';
    if (status === 'acordado') return 'bg-blue-100 text-blue-800';
    if (status === 'em_negociacao') return 'bg-yellow-100 text-yellow-800';
    return 'bg-red-100 text-red-800';
}

export function DebtorNegotiations({
    debtor,
    negotiations,
    localReceipts,
    onCreateNegotiation,
    onShowPaymentLinks,
    onUploadReceipt,
    onViewReceipt,
    onManualApproval,
    lockedByOther,
    lockedByName,
}: DebtorNegotiationsProps) {
    const [expandedNegotiations, setExpandedNegotiations] = useState<string[]>([]);

    const toggleNegotiation = (negotiationId: string) => {
        setExpandedNegotiations(prev =>
            prev.includes(negotiationId)
                ? prev.filter(id => id !== negotiationId)
                : [...prev, negotiationId]
        );
    };

    return (
        <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b flex items-center justify-between">
                <h2 className="text-gray-900">Negociações</h2>
                {negotiations.length > 0 && (
                    <Button variant="primary" icon={Plus} onClick={onCreateNegotiation}>
                        Nova Negociação
                    </Button>
                )}
            </div>

            {negotiations.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                    {lockedByOther ? (
                        <p className="text-red-500">
                            Em negociação por <strong>{lockedByName}</strong>
                        </p>
                    ) : (
                        <>
                            <p>Nenhuma negociação registrada ainda.</p>
                            <Button variant="primary" icon={Plus} onClick={onCreateNegotiation} className="mt-4">
                                Iniciar Primeira Negociação
                            </Button>
                        </>
                    )}
                </div>
            ) : (
                <div className="divide-y divide-gray-200">
                    {negotiations.map(negotiation => (
                        <div key={negotiation.id} className="border-b last:border-b-0">
                            <button
                                onClick={() => toggleNegotiation(negotiation.id)}
                                className="w-full p-6 hover:bg-gray-50 transition-colors"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex-1 grid grid-cols-6 gap-4 text-left">
                                        <div>
                                            <p className="text-gray-500 text-xs mb-1">Status Atual</p>
                                            <div className="flex flex-col gap-1">
                                                <span className={`px-2 py-1 rounded-full text-xs inline-block w-fit ${getNegotiationStatusColor(negotiation.status)}`}>
                                                    {getNegotiationStatusLabel(negotiation.status)}
                                                </span>
                                                {negotiation.createdByName && (
                                                    <span className="px-2 py-1 rounded-full text-xs inline-block w-fit bg-purple-100 text-purple-800">
                                                        {negotiation.createdByName}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs mb-1">Data da Negociação</p>
                                            <p className="text-gray-900">{formatDate(negotiation.createdAt)}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs mb-1">Desconto</p>
                                            <p className="text-gray-900">
                                                {negotiation.discountPercent
                                                    ? `${negotiation.discountPercent.toFixed(1)}%`
                                                    : negotiation.discountAmount
                                                        ? formatCurrency(negotiation.discountAmount)
                                                        : '-'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs mb-1">Valor Original da Dívida</p>
                                            <p className="text-gray-900">{formatCurrency(negotiation.originalAmount)}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs mb-1">Valor Já Recuperado</p>
                                            <p className="text-green-600">{formatCurrency(negotiation.amountRecovered || 0)}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs mb-1">Saldo Remanescente</p>
                                            <p className="text-red-600">{formatCurrency(negotiation.remainingBalance || negotiation.proposedAmount)}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 ml-4">
                                        <div
                                            onClick={(e) => { e.stopPropagation(); onShowPaymentLinks(); }}
                                            className="inline-flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-md transition-colors text-sm cursor-pointer"
                                        >
                                            <LinkIcon className="w-5 h-5" />
                                            Links
                                        </div>
                                        {expandedNegotiations.includes(negotiation.id)
                                            ? <ChevronUp className="w-5 h-5 text-gray-400" />
                                            : <ChevronDown className="w-5 h-5 text-gray-400" />
                                        }
                                    </div>
                                </div>
                            </button>

                            {expandedNegotiations.includes(negotiation.id) && (
                                <div className="pb-6">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead className="bg-gray-50 border-b border-gray-200">
                                                <tr>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Status</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Data Vencimento</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Nº Parcela</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Forma de Pagamento</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Base</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Juros</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Multa</th>
                                                    <th className="px-4 py-3 text-left text-gray-700 text-xs uppercase">Valor Total</th>
                                                    <th className="px-4 py-3 text-center text-gray-700 text-xs uppercase">Comprovante</th>
                                                    <th className="px-4 py-3 text-center text-gray-700 text-xs uppercase">Aprovação Manual</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200">
                                                {negotiation.negotiationInstallments && negotiation.negotiationInstallments.length > 0 ? (
                                                    negotiation.negotiationInstallments.map((installment: NegotiationInstallment) => (
                                                        <tr key={installment.id} className="hover:bg-gray-50">
                                                            <td className="px-4 py-3">{getStatusBadge(installment.status)}</td>
                                                            <td className="px-4 py-3 text-gray-900">{installment.dueDate ? formatDate(installment.dueDate) : '-'}</td>
                                                            <td className="px-4 py-3 text-gray-900">{installment.numero}</td>
                                                            <td className="px-4 py-3 text-gray-900">{installment.paymentMethod || '-'}</td>
                                                            <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valorBase)}</td>
                                                            <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.juros)}</td>
                                                            <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.multa)}</td>
                                                            <td className="px-4 py-3 text-gray-900">{formatCurrency(installment.valor)}</td>
                                                            <td className="px-4 py-3 text-center">
                                                                {installment.receiptId ? (
                                                                    <button
                                                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                                                                        title="Ver Comprovante"
                                                                        onClick={() => onViewReceipt(installment.receiptId!)}
                                                                    >
                                                                        <Eye className="w-4 h-4" />
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                                                                        title="Upload de Comprovante"
                                                                        onClick={() => onUploadReceipt(installment, negotiation.id)}
                                                                    >
                                                                        <Upload className="w-4 h-4" />
                                                                    </button>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-center">
                                                                {installment.status === 'pago' ? (
                                                                    <span className="text-green-600 text-xs">✓ Aprovado</span>
                                                                ) : (
                                                                    <button
                                                                        className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                                                                        title="Aprovar Manualmente"
                                                                        onClick={() => onManualApproval(installment, negotiation.id)}
                                                                    >
                                                                        <CheckCircle className="w-4 h-4" />
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                ) : (
                                                    <tr>
                                                        <td colSpan={10} className="px-4 py-6 text-center text-gray-500">
                                                            Nenhuma parcela registrada nesta negociação
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
