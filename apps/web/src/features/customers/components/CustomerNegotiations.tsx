'use client';

import { useState } from 'react';
import { Link as LinkIcon, Upload, Eye, Plus, CheckCircle, Archive } from 'lucide-react';
import { Customer, Negotiation } from '@/types';
import { formatCurrency, formatDate, formatDateOnly } from '@/lib/utils/formatters';
import { ReceiptNote } from '@/features/receipts/components/ReceiptNote';
import { Button } from '@/components/ui/Button';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';

interface LocalReceipt {
    id: string;
    negotiationId: string;
    fileName: string;
    fileType: string;
    fileData: string;
    uploadedBy: string;
    uploadedAt: string;
    notes?: string | null;
    status?: string;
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
    /**
     * Cliente na blacklist: o backend recusa criar negociação (422), então os
     * atalhos "Nova Negociação"/"Iniciar Primeira Negociação" deste bloco não
     * podem aparecer clicáveis. O motivo já está na faixa vermelha do topo do
     * perfil — aqui basta não oferecer o caminho.
     */
    blacklisted?: boolean;
    /**
     * Espelha a permissão `mark_adimplente` exigida por POST
     * /negotiations/:id/manual-approval. Sem isso o botão "Aprovar Manualmente"
     * aparecia para o operador, que não a tem: a linha piscava "concluído" e
     * voltava, sem explicação nenhuma na tela.
     */
    canApproveManually?: boolean;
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

function getNegotiationStatusVariant(status: string): BadgeVariant {
    if (status === 'concluido') return 'success';
    if (status === 'acordado') return 'purple';
    if (status === 'em_andamento') return 'info';
    return 'danger';
}

function getChargeStatusLabel(status: string) {
    const labels: Record<string, string> = {
        PENDING: 'Pendente',
        PAID: 'Pago',
        OVERDUE: 'Atrasado',
    };
    return labels[status] || status;
}

function getChargeStatusVariant(status: string): BadgeVariant {
    if (status === 'PAID') return 'success';
    if (status === 'OVERDUE') return 'danger';
    return 'default';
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
    blacklisted = false,
    canApproveManually = false,
}: CustomerNegotiationsProps) {
    const [openNegotiationId, setOpenNegotiationId] = useState<string | undefined>(undefined);

    return (
        <div className="bg-white rounded-sm border-2 border-light-400 overflow-hidden">
            <div className="p-6 border-b flex items-center justify-between">
                <h2 className="text-text-primary">Negociações</h2>
                {negotiations.length > 0 && !blacklisted && (
                    <Button variant="primary" icon={Plus} onClick={onCreateNegotiation}>
                        Nova Negociação
                    </Button>
                )}
            </div>

            {negotiations.length === 0 ? (
                <div className="p-8 text-center text-text-secondary">
                    {blacklisted ? (
                        <p className="text-status-red">
                            Aluno na blacklist — não é possível registrar negociação.
                        </p>
                    ) : lockedByOther ? (
                        <p className="text-status-red">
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
                        // Anexar o comprovante não confirma o pagamento: a liderança
                        // valida antes, e só então a aprovação manual dá a baixa
                        // (o backend recusa sem comprovante validado). Antes o botão
                        // abria com qualquer comprovante e a recusa vinha depois.
                        const hasValidatedReceipt = localReceipts.some(
                            r => r.negotiationId === negotiation.id && r.status === 'validado',
                        );
                        const isConcluded = negotiation.status === 'concluido';
                        const canArchive = ARCHIVABLE_STATUSES.includes(negotiation.status);
                        const paymentPlan = negotiation.paymentPlan ?? [];

                        return (
                            <AccordionItem key={negotiation.id} value={negotiation.id}>
                                <div className="flex items-center hover:bg-light-200 transition-colors">
                                    <AccordionTrigger className="flex-1 px-6 py-4 hover:no-underline">
                                        <div className="flex-1 grid grid-cols-6 gap-4 text-left w-full">
                                            <div>
                                                <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Status Atual</p>
                                                <div className="flex flex-col gap-1">
                                                    <Badge variant={getNegotiationStatusVariant(negotiation.status)} className="w-fit">
                                                        {getNegotiationStatusLabel(negotiation.status)}
                                                    </Badge>
                                                    {negotiation.createdByName && (
                                                        <Badge className="w-fit">{negotiation.createdByName}</Badge>
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Data da Negociação</p>
                                                <p className="text-text-primary">{formatDate(negotiation.createdAt)}</p>
                                            </div>
                                            <div>
                                                <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Desconto</p>
                                                <p className="text-text-primary">
                                                    {negotiation.discountPercent
                                                        ? `${negotiation.discountPercent.toFixed(1)}%`
                                                        : negotiation.discountAmount
                                                            ? formatCurrency(negotiation.discountAmount)
                                                            : '-'}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Valor Original da Dívida</p>
                                                <p className="text-text-primary">{formatCurrency(negotiation.originalAmount)}</p>
                                            </div>
                                            <div>
                                                <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Valor Já Recuperado</p>
                                                <p className="text-status-green">{formatCurrency(negotiation.amountRecovered || 0)}</p>
                                            </div>
                                            <div>
                                                <p className="text-text-secondary text-label uppercase tracking-wide mb-1">Saldo Remanescente</p>
                                                <p className="text-status-red">{formatCurrency(negotiation.remainingBalance ?? negotiation.proposedAmount)}</p>
                                            </div>
                                        </div>
                                    </AccordionTrigger>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onShowPaymentLinks(negotiation.id); }}
                                        className="inline-flex items-center gap-2 px-4 py-2 mr-4 text-text-primary hover:bg-light-200 rounded-sm transition-colors text-body-md cursor-pointer flex-shrink-0"
                                    >
                                        <LinkIcon className="w-5 h-5" />
                                        Links
                                    </button>
                                </div>

                                <AccordionContent className="px-6">
                                    {/* Cobranças: Aluno -> Negociação -> Cobranças (parcelas/boletos gerados) */}
                                    <div className="mb-4">
                                        <p className="text-text-secondary text-label mb-2 uppercase tracking-wide">Cobranças</p>
                                        {paymentPlan.length === 0 ? (
                                            <p className="text-text-secondary text-body-md">Nenhuma cobrança gerada para esta negociação.</p>
                                        ) : (
                                            <div className="border border-light-400 rounded-sm overflow-hidden">
                                                <table className="w-full text-body-md">
                                                    <thead className="bg-white border-b border-light-400">
                                                        <tr>
                                                            <th className="px-4 py-2 text-left text-text-secondary text-label-bold uppercase tracking-wider">Parcela</th>
                                                            <th className="px-4 py-2 text-left text-text-secondary text-label-bold uppercase tracking-wider">Vencimento</th>
                                                            <th className="px-4 py-2 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor</th>
                                                            <th className="px-4 py-2 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-light-400">
                                                        {paymentPlan.map(charge => (
                                                            <tr key={charge.id}>
                                                                <td className="px-4 py-2 text-text-primary">{charge.sequenceNumber}</td>
                                                                <td className="px-4 py-2 text-text-primary">{formatDateOnly(charge.dueDate)}</td>
                                                                <td className="px-4 py-2 text-text-primary">{formatCurrency(charge.amount)}</td>
                                                                <td className="px-4 py-2">
                                                                    <Badge variant={getChargeStatusVariant(charge.status)}>
                                                                        {getChargeStatusLabel(charge.status)}
                                                                    </Badge>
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
                                                className="inline-flex items-center gap-2 px-4 py-2 text-brand hover:bg-brand/10 rounded-sm text-body-md"
                                                onClick={() => onViewReceipt(receipt.id)}
                                            >
                                                <Eye className="w-4 h-4" /> Ver Comprovante
                                            </button>
                                        ) : (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 text-text-primary hover:bg-light-200 rounded-sm text-body-md"
                                                onClick={() => onUploadReceipt(negotiation.id)}
                                            >
                                                <Upload className="w-4 h-4" /> Upload de Comprovante
                                            </button>
                                        )}
                                        {isConcluded ? (
                                            <span className="text-status-green text-body-md inline-flex items-center gap-1">
                                                <CheckCircle className="w-4 h-4" /> Concluída
                                            </span>
                                        ) : canApproveManually && (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 rounded-sm text-body-md text-black hover:bg-light-200 disabled:text-text-secondary disabled:hover:bg-transparent disabled:cursor-not-allowed"
                                                onClick={() => onManualApproval(negotiation.id)}
                                                disabled={!hasValidatedReceipt}
                                                title={
                                                    hasValidatedReceipt
                                                        ? 'Pagamento único: conclui a negociação. Acordo parcelado: registra só a entrada.'
                                                        : hasReceipt
                                                            ? 'O comprovante precisa ser validado pela liderança antes'
                                                            : 'Anexe o comprovante antes de aprovar manualmente'
                                                }
                                            >
                                                <CheckCircle className="w-4 h-4" /> Aprovar Manualmente
                                            </button>
                                        )}
                                        {!isConcluded && canApproveManually && !hasValidatedReceipt && (
                                            <span className="text-text-secondary text-caption">
                                                {hasReceipt
                                                    ? 'Comprovante aguardando validação da liderança. Depois de validado, use "Aprovar Manualmente".'
                                                    : 'Anexe o comprovante para habilitar a aprovação manual'}
                                            </span>
                                        )}
                                        {!isConcluded && canApproveManually && hasValidatedReceipt && (
                                            <span className="text-text-secondary text-caption">
                                                Comprovante validado. &quot;Aprovar Manualmente&quot; conclui a negociação se for pagamento único (cobranças em aberto são canceladas). Em acordo parcelado, registra só a entrada e cancela só a cobrança da entrada; as parcelas seguem pelas cobranças.
                                            </span>
                                        )}
                                        {canArchive && (
                                            <button
                                                className="inline-flex items-center gap-2 px-4 py-2 text-text-secondary hover:bg-light-200 rounded-sm text-body-md"
                                                onClick={() => onArchiveNegotiation(negotiation.id)}
                                            >
                                                <Archive className="w-4 h-4" /> Arquivar Negociação
                                            </button>
                                        )}
                                    </div>
                                    <ReceiptNote notes={receipt?.notes} className="mt-2 px-4" />
                                </AccordionContent>
                            </AccordionItem>
                        );
                    })}
                </Accordion>
            )}
        </div>
    );
}
