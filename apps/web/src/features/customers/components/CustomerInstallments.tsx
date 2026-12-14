'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Upload, Check, X as XIcon, FileText } from 'lucide-react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Installment } from '@/features/customers/types/customer.types';
import { formatCurrency, formatDate, formatDateOnly, isDueTodayOrLater } from '@/lib/utils/formatters';
import { InstallmentStats } from '@/features/customers/hooks/useCustomerDetail';
import { InstallmentReceipt } from '@/features/customers/hooks/useInstallmentReceipts';
import { CustomerReceiptUploadModal } from '@/features/customers/components/CustomerReceiptUploadModal';
import { ReceiptNote } from '@/features/receipts/components/ReceiptNote';
import { openReceiptFile } from '@/features/receipts/utils/open-receipt-file';

/**
 * Comprovante de parcela já paga por fora (ver useInstallmentReceipts). Opcional:
 * sem ela a tabela é só leitura, como sempre foi.
 */
export interface InstallmentReceiptActions {
    latestByInstallment: Record<string, InstallmentReceipt>;
    upload: (installmentId: string, label: string, file: File, fileData: string, notes?: string) => Promise<void>;
    review: (receipt: InstallmentReceipt, decision: 'validado' | 'rejeitado') => Promise<void>;
    canUpload: boolean;
    /** ADMIN/DEV/MANAGER — mesma regra de PATCH /receipts/:id/status. */
    canReview: boolean;
}

interface CustomerInstallmentsProps {
    installments: Installment[];
    installmentStats: InstallmentStats;
    receiptActions?: InstallmentReceiptActions;
}

const RECEIPT_BADGE: Record<string, { variant: BadgeVariant; label: string }> = {
    pendente: { variant: 'warning', label: 'Em análise' },
    validado: { variant: 'success', label: 'Validado' },
    rejeitado: { variant: 'danger', label: 'Rejeitado' },
};

// PENDING com vencimento a partir de hoje é "A vencer": desde 05/10/2026 o sync
// traz o cronograma inteiro da dívida (parcelas_recebimento), não só o que já
// atrasou. PENDING com vencimento passado (dívida manual sem atualizar) segue
// "Pendente".
function getStatusBadge(status: string, dueDate?: string | null, paymentInReview?: boolean) {
    // Parcela coberta por negociação que é só o pagamento dela (1x, sem entrada):
    // o aluno pagou, falta confirmar. "Renegociado" confundia (07/12/2026).
    if (status === 'RENEGOTIATED' && paymentInReview) {
        return <Badge variant="warning">Pagamento em análise</Badge>;
    }
    if (status === 'PENDING' && isDueTodayOrLater(dueDate)) {
        return <Badge variant="info">A vencer</Badge>;
    }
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

// Filtro do histórico. "Todas" é o comportamento de sempre; "Pagas" reúne as
// parcelas já quitadas (pagas na origem, pela negociação ou por comprovante).
type InstallmentFilter = 'all' | 'open' | 'paid';

const FILTERS: { id: InstallmentFilter; label: string }[] = [
    { id: 'all', label: 'Todas' },
    { id: 'open', label: 'Em aberto' },
    { id: 'paid', label: 'Pagas' },
];

const OPEN_STATUSES = ['PENDING', 'OVERDUE'];

export function CustomerInstallments({ installments, installmentStats, receiptActions }: CustomerInstallmentsProps) {
    const [showSection, setShowSection] = useState(false);
    const [filter, setFilter] = useState<InstallmentFilter>('all');
    // Parcela cujo comprovante está sendo enviado (abre o modal de upload).
    const [uploadTarget, setUploadTarget] = useState<Installment | null>(null);
    const [reviewingId, setReviewingId] = useState<string | null>(null);

    if (!installments || installments.length === 0) return null;

    // Cronograma em ordem de vencimento: com as parcelas futuras, a ordem de
    // chegada misturava vencidas e a vencer.
    const ordenadas = [...installments].sort(
        (a, b) => new Date(a.dueDate ?? 0).getTime() - new Date(b.dueDate ?? 0).getTime(),
    );
    const visiveis = ordenadas.filter(i =>
        filter === 'all' ? true : filter === 'paid' ? i.status === 'PAID' : OPEN_STATUSES.includes(i.status),
    );
    const paidCount = ordenadas.filter(i => i.status === 'PAID').length;

    // Total em Aberto = o que ainda não foi pago: a pagar (inclui a vencer) +
    // vencido. Antes subtraía também o já pago — que nunca está em nenhuma das
    // duas parcelas da soma —, e quem tinha parcela paga aparecia devendo menos.
    const totalEmAberto = installmentStats.totalPending + installmentStats.totalOverdue;

    const labelFor = (i: Installment) => (i.sequenceNumber ? `parcela ${i.sequenceNumber}` : 'parcela');

    // Ações de comprovante por parcela: enviar (parcela em aberto, sem comprovante
    // em análise) e, para quem revisa, ver/validar/rejeitar o que está em análise.
    const renderReceiptCell = (installment: Installment) => {
        if (!receiptActions) return null;
        const receipt = receiptActions.latestByInstallment[installment.id];
        const isOpen = OPEN_STATUSES.includes(installment.status);
        const badge = receipt ? RECEIPT_BADGE[receipt.status] : undefined;
        const busy = reviewingId === receipt?.id;
        const doReview = async (decision: 'validado' | 'rejeitado') => {
            if (!receipt) return;
            setReviewingId(receipt.id);
            try { await receiptActions.review(receipt, decision); } finally { setReviewingId(null); }
        };
        return (
            <div className="flex flex-wrap items-center gap-2">
                {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
                {receipt && (
                    <button
                        type="button"
                        onClick={() => openReceiptFile(receipt.id)}
                        className="p-1.5 text-black hover:bg-light-200 rounded-sm"
                        title={`Ver comprovante (${receipt.fileName})`}
                        aria-label={`Ver comprovante (${receipt.fileName})`}
                    >
                        <FileText className="w-4 h-4" />
                    </button>
                )}
                {receipt?.status === 'pendente' && receiptActions.canReview && isOpen && (
                    <>
                        <button onClick={() => doReview('validado')} disabled={busy} className="p-1.5 text-black hover:bg-light-200 rounded-sm disabled:opacity-50" title="Validar e dar a parcela como paga">
                            <Check className="w-4 h-4" />
                        </button>
                        <button onClick={() => doReview('rejeitado')} disabled={busy} className="p-1.5 text-black hover:bg-light-200 rounded-sm disabled:opacity-50" title="Rejeitar comprovante">
                            <XIcon className="w-4 h-4" />
                        </button>
                    </>
                )}
                {isOpen && receiptActions.canUpload && receipt?.status !== 'pendente' && (
                    <Button type="button" size="xs" variant="outline" icon={Upload} onClick={() => setUploadTarget(installment)}>
                        {receipt?.status === 'rejeitado' ? 'Reenviar' : 'Enviar comprovante'}
                    </Button>
                )}
                {!receipt && !isOpen && <span className="text-text-secondary">—</span>}
                <ReceiptNote notes={receipt?.notes} className="basis-full max-w-xs" />
            </div>
        );
    };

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
                    <div className="flex flex-wrap gap-2 mb-4" role="radiogroup" aria-label="Filtrar parcelas">
                        {FILTERS.map(f => (
                            <Button
                                key={f.id}
                                type="button"
                                size="sm"
                                role="radio"
                                aria-checked={filter === f.id}
                                variant={filter === f.id ? 'primary' : 'outline'}
                                onClick={() => setFilter(f.id)}
                            >
                                {f.id === 'paid' ? `${f.label} (${paidCount})` : f.label}
                            </Button>
                        ))}
                    </div>
                    {visiveis.length === 0 && (
                        <p className="text-body-md text-text-secondary mb-4">
                            {filter === 'paid' ? 'Nenhuma parcela paga registrada para este aluno.' : 'Nenhuma parcela em aberto.'}
                        </p>
                    )}
                    <div className="overflow-x-auto">
                        <table className="w-full text-body-md">
                            <thead className="bg-white border-b border-light-400">
                                <tr>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Status</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Data Vencimento</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Nº Parcela</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Valor</th>
                                    <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Pago em</th>
                                    {receiptActions && (
                                        <th className="px-4 py-3 text-left text-text-secondary text-label-bold uppercase tracking-wider">Comprovante</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-400">
                                {visiveis.map(installment => (
                                    <tr key={installment.id} className="hover:bg-light-200">
                                        <td className="px-4 py-3">{getStatusBadge(installment.status, installment.dueDate, installment.paymentInReview)}</td>
                                        <td className="px-4 py-3 text-text-primary">{formatDateOnly(installment.dueDate)}</td>
                                        <td className="px-4 py-3 text-text-primary">{installment.sequenceNumber || '—'}</td>
                                        <td className="px-4 py-3 text-text-primary">{formatCurrency(installment.amount)}</td>
                                        <td className="px-4 py-3 text-text-primary">
                                            {installment.status === 'PAID'
                                                ? (installment.paidAt ? formatDate(installment.paidAt) : 'Data não informada')
                                                : '—'}
                                        </td>
                                        {receiptActions && (
                                            <td className="px-4 py-3">{renderReceiptCell(installment)}</td>
                                        )}
                                    </tr>
                                ))}
                                <tr className="bg-brand/10">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Valor Pago</td>
                                    <td className="px-4 py-3 text-status-green">{formatCurrency(installmentStats.totalPaid)}</td>
                                    <td />
                                    {receiptActions && <td />}
                                </tr>
                                <tr className="bg-status-orange/10">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Valor a Pagar</td>
                                    <td className="px-4 py-3 text-status-orange">{formatCurrency(installmentStats.totalPending)}</td>
                                    <td />
                                    {receiptActions && <td />}
                                </tr>
                                <tr className="bg-status-red/10">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Valor Vencido</td>
                                    <td className="px-4 py-3 text-status-red">{formatCurrency(installmentStats.totalOverdue)}</td>
                                    <td />
                                    {receiptActions && <td />}
                                </tr>
                                <tr className="bg-light-200 text-body-md-semi">
                                    <td colSpan={3} className="px-4 py-3 text-text-primary">Total em Aberto</td>
                                    <td className="px-4 py-3 text-text-primary">{formatCurrency(totalEmAberto)}</td>
                                    <td />
                                    {receiptActions && <td />}
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {receiptActions && (
                <CustomerReceiptUploadModal
                    isOpen={!!uploadTarget}
                    onClose={() => setUploadTarget(null)}
                    onConfirm={async (file, fileData, notes) => {
                        if (!uploadTarget) return;
                        await receiptActions.upload(uploadTarget.id, labelFor(uploadTarget), file, fileData, notes);
                        setUploadTarget(null);
                    }}
                />
            )}
        </div>
    );
}
