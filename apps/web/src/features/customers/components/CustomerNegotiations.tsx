'use client';

import { useState } from 'react';
import { Link as LinkIcon, Upload, Eye, Plus, CheckCircle, Archive } from 'lucide-react';
import { Customer, Negotiation } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Button } from '@/components/ui/Button';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';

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
    onArchiveNegotiation: (negotiationId: string) => void;
    lockedByOther?: boolean;
    lockedByName?: string | null;
}

const ARCHIVABLE_STATUSES = ['concluido', 'cancelado'];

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
    if (status === 'concluido') return 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]';
    if (status === 'acordado') return 'bg-[#d500f9]/10 text-[#d500f9] border border-[#d500f9]';
    if (status === 'em_andamento') return 'bg-[#2979ff]/10 text-[#2979ff] border border-[#2979ff]';
    return 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]';
}

function getChargeStatusLabel(status: string) {
    const labels: Record<string, string> = {
        PENDING: 'Pendente',
        PAID: 'Pago',
        OVERDUE: 'Atrasado',
    };
    return labels[status] || status;
}

function getChargeStatusColor(status: string) {
    if (status === 'PAID') return 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]';
    if (status === 'OVERDUE') return 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]';
    return 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]';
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
    onArchiveNegotiation,
    lockedByOther,
    lockedByName,
}: CustomerNegotiationsProps) {
    const [openNegotiationId, setOpenNegotiationId] = useState<string | undefined>(undefined);

    return (
        <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden">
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
                <Accordion
                    type="single"
                    collapsible
                    value={openNegotiationId}
                    onValueChange={setOpenNegotiationId}
                >
                    {negotiations.map(negotiation => {
                        const receipt = localReceipts.find(r => r.negotiationId === negotiation.id);
                        const hasReceipt = !!receipt;
                        const isConcluded = negotiation.status === 'concluido';
                        const canArchive = ARCHIVABLE_STATUSES.includes(negotiation.status);
                        const paymentPlan = negotiation.paymentPlan ?? [];

                        return (
                            <AccordionItem key={negotiation.id} value={negotiation.id}>
                                <div className="flex items-center hover:bg-gray-50 transition-colors">
                                    <AccordionTrigger className="flex-1 px-6 py-4 hover:no-underline">
                                        <div className="flex-1 grid grid-cols-6 gap-4 text-left w-full">
                                            <div>
                                                <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Status Atual</p>
                                                <div className="flex flex-col gap-1">
                                                    <span className={`whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal inline-block w-fit ${getNegotiationStatusColor(negotiation.status)}`}>
                                                        {getNegotiationStatusLabel(negotiation.status)}
                                                    </span>
                                                    {negotiation.createdByName && (
                                                        <span className="whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal inline-block w-fit bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]">
                                                            {negotiation.createdByName}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Data da Negociação</p>
                                                <p className="text-gray-900">{formatDate(negotiation.createdAt)}</p>
                                            </div>
                                            <div>
                                                <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Desconto</p>
                                                <p className="text-gray-900">
                                                    {negotiation.discountPercent
                                                        ? `${negotiation.discountPercent.toFixed(1)}%`
                                                        : negotiation.discountAmount
                                                            ? formatCurrency(negotiation.discountAmount)
                                                            : '-'}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Valor Original da Dívida</p>
                                                <p className="text-gray-900">{formatCurrency(negotiation.originalAmount)}</p>
                                            </div>
                                            <div>
                                                <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Valor Já Recuperado</p>
                                                <p className="text-green-600">{formatCurrency(negotiation.amountRecovered || 0)}</p>
                                            </div>
                                            <div>
                                                <p className="text-[#808080] text-[10px] font-normal uppercase tracking-wide mb-1">Saldo Remanescente</p>
                                                <p className="text-red-600">{formatCurrency(negotiation.remainingBalance ?? negotiation.proposedAmount)}</p>
                                            </div>
                                        </div>
                                    </AccordionTrigger>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onShowPaymentLinks(negotiation.id); }}
                                        className="inline-flex items-center gap-2 px-4 py-2 mr-4 text-gray-700 hover:bg-gray-100 rounded-md transition-colors text-sm cursor-pointer flex-shrink-0"
                                    >
                                        <LinkIcon className="w-5 h-5" />
                                        Links
                                    </button>
                                </div>

                                <AccordionContent className="px-6">
                                    {/* Cobranças: Aluno -> Negociação -> Cobranças (parcelas/boletos gerados) */}
                                    <div className="mb-4">
                                        <p className="text-[#808080] text-[10px] font-normal mb-2 uppercase tracking-wide">Cobranças</p>
                                        {paymentPlan.length === 0 ? (
                                            <p className="text-gray-400 text-sm">Nenhuma cobrança gerada para esta negociação.</p>
                                        ) : (
                                            <div className="border border-gray-200 rounded-md overflow-hidden">
                                                <table className="w-full text-sm">
                                                    <thead className="bg-white border-b border-gray-200">
                                                        <tr>
                                                            <th className="px-4 py-2 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Parcela</th>
                                                            <th className="px-4 py-2 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Vencimento</th>
                                                            <th className="px-4 py-2 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Valor</th>
                                                            <th className="px-4 py-2 text-left text-[#808080] text-[10px] font-bold uppercase tracking-wider">Status</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-100">
                                                        {paymentPlan.map(charge => (
                                                            <tr key={charge.id}>
                                                                <td className="px-4 py-2 text-gray-900">{charge.sequenceNumber}</td>
                                                                <td className="px-4 py-2 text-gray-900">{formatDate(charge.dueDate)}</td>
                                                                <td className="px-4 py-2 text-gray-900">{formatCurrency(charge.amount)}</td>
                                                                <td className="px-4 py-2">
                                                                    <span className={`whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${getChargeStatusColor(charge.status)}`}>
                                                                        {getChargeStatusLabel(charge.status)}
                                                                    </span>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex items-center flex-wrap gap-3">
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
                                                className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm text-green-600 hover:bg-green-50 disabled:text-gray-400 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                                                onClick={() => onManualApproval(negotiation.id)}
                                                disabled={!hasReceipt}
                                                title={hasReceipt ? undefined : 'Anexe o comprovante antes de aprovar manualmente'}
                                            >
                                                <CheckCircle className="w-4 h-4" /> Aprovar Manualmente
                                            </button>
                                        )}
                                        {!isConcluded && !hasReceipt && (
                                            <span className="text-gray-400 text-xs">
                                                Anexe o comprovante para habilitar a aprovação manual
                                            </span>
                                        )}
                                        {canArchive && (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-md text-sm"
                                                onClick={() => onArchiveNegotiation(negotiation.id)}
                                            >
                                                <Archive className="w-4 h-4" /> Arquivar Negociação
                                            </button>
                                        )}
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        );
                    })}
                </Accordion>
            )}
        </div>
    );
}
