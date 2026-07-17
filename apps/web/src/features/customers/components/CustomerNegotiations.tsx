'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Link as LinkIcon, Upload, Eye, Plus, CheckCircle, Trash2 } from 'lucide-react';
import { Customer, Negotiation } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';

interface LocalReceipt {
    id: string;
    negotiationId: string;
    fileName: string;
    fileType: string;
    fileData: string;
    uploadedBy: string;
    uploadedAt: string;
}

interface CustomerNegotiationsProps {
    customer: Customer;
    negotiations: Negotiation[];
    localReceipts: LocalReceipt[];
    onCreateNegotiation: () => void;
    onShowPaymentLinks: (negotiationId: string) => void;
    onUploadReceipt: (negotiationId: string) => void;
    onViewReceipt: (receiptId: string) => void;
    onManualApproval: (negotiationId: string) => void;
    onDiscardNegotiation?: (negotiationId: string) => void;
    lockedByOther?: boolean;
    lockedByName?: string | null;
}

function getNegotiationStatusLabel(status: string) {
    const labels: Record<string, string> = {
        pendente: 'Pendente',
        em_andamento: 'Em Andamento',
        acordado: 'Acordado',
        cancelado: 'Cancelado',
        concluido: 'Concluído',
    };
    return labels[status] || (status.charAt(0).toUpperCase() + status.slice(1));
}

function getNegotiationStatusColor(status: string) {
    if (status === 'concluido') return 'bg-green-100 text-green-800';
    if (status === 'acordado') return 'bg-blue-100 text-blue-800';
    if (status === 'em_andamento') return 'bg-yellow-100 text-yellow-800';
    return 'bg-red-100 text-red-800';
}

export function CustomerNegotiations({
    customer: _customer,
    negotiations,
    localReceipts,
    onCreateNegotiation,
    onShowPaymentLinks,
    onUploadReceipt,
    onViewReceipt,
    onManualApproval,
    onDiscardNegotiation,
    lockedByOther,
    lockedByName,
}: CustomerNegotiationsProps) {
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
                    {negotiations.map(negotiation => {
                        const receipt = localReceipts.find(r => r.negotiationId === negotiation.id);
                        const isConcluded = negotiation.status === 'concluido';
                        return (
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
                                                <p className="text-red-600">{formatCurrency(negotiation.remainingBalance ?? negotiation.proposedAmount)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 ml-4">
                                            <div
                                                onClick={(e) => { e.stopPropagation(); onShowPaymentLinks(negotiation.id); }}
                                                className="inline-flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-md transition-colors text-sm cursor-pointer"
                                            >
                                                <LinkIcon className="w-5 h-5" />
                                                Links
                                            </div>
                                            {onDiscardNegotiation && (
                                                <div
                                                    onClick={(e) => { e.stopPropagation(); onDiscardNegotiation(negotiation.id); }}
                                                    className="inline-flex items-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded-md transition-colors text-sm cursor-pointer"
                                                    title="Descartar negociação"
                                                >
                                                    <Trash2 className="w-5 h-5" />
                                                    Descartar
                                                </div>
                                            )}
                                            {expandedNegotiations.includes(negotiation.id)
                                                ? <ChevronUp className="w-5 h-5 text-gray-400" />
                                                : <ChevronDown className="w-5 h-5 text-gray-400" />
                                            }
                                        </div>
                                    </div>
                                </button>

                                {expandedNegotiations.includes(negotiation.id) && (
                                    <div className="px-6 pb-6 flex items-center gap-3">
                                        {receipt ? (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-md text-sm"
                                                onClick={() => onViewReceipt(receipt.id)}
                                            >
                                                <Eye className="w-4 h-4" /> Ver Comprovante
                                            </button>
                                        ) : (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-md text-sm"
                                                onClick={() => onUploadReceipt(negotiation.id)}
                                            >
                                                <Upload className="w-4 h-4" /> Upload de Comprovante
                                            </button>
                                        )}
                                        {isConcluded ? (
                                            <span className="text-green-600 text-sm inline-flex items-center gap-1">
                                                <CheckCircle className="w-4 h-4" /> Concluída
                                            </span>
                                        ) : (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 text-green-600 hover:bg-green-50 rounded-md text-sm"
                                                onClick={() => onManualApproval(negotiation.id)}
                                            >
                                                <CheckCircle className="w-4 h-4" /> Aprovar Manualmente
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
