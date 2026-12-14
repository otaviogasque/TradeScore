'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FastForward, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { FloatingLabelInput } from '@/components/ui/FloatingLabelInput';
import { formatCurrency, formatDateOnly } from '@/lib/utils/formatters';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';
import { billingService } from '@/features/payments/services/billing.service';
import { auditService } from '@/features/audit/services/audit.service';
import { AdvancePreview } from '../types/charge.types';

type AdvanceMethod = 'PIX' | 'BOLETO';

const METHOD_OPTIONS: { value: AdvanceMethod; label: string }[] = [
    { value: 'PIX', label: 'PIX' },
    { value: 'BOLETO', label: 'Boleto' },
];

function hojeIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diaAnterior(iso: string): string {
    const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
}

/**
 * Adiantamento de parcelas de uma negociação com cobranças já geradas.
 *
 * O operador escolhe QUANTAS parcelas adiantar; quais é regra do backend: as N
 * últimas pendentes (o prazo encurta, as próximas continuam iguais). O valor é o
 * de face delas com o desconto de antecipação (5%), e sai numa cobrança nova.
 * As parcelas cobertas só são canceladas quando essa cobrança for paga. Tudo é
 * recalculado no backend (NegotiationAdvanceService): aqui é só a simulação.
 */
export function AdvanceInstallmentsPanel({
    negotiation,
    onCancel,
    onCreated,
}: {
    negotiation: Negotiation;
    onCancel: () => void;
    onCreated: () => void;
}) {
    const [preview, setPreview] = useState<AdvancePreview | null>(null);
    const [installments, setInstallments] = useState(1);
    const [method, setMethod] = useState<AdvanceMethod>('PIX');
    const [dueDate, setDueDate] = useState(hojeIso());
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        let ativo = true;
        // Debounce curto: o campo numérico dispara a cada tecla.
        const timer = setTimeout(() => {
            setLoading(true);
            billingService
                .getAdvancePreview(negotiation.id, installments > 0 ? installments : undefined)
                .then((data) => { if (ativo) setPreview(data); })
                .catch(() => { if (ativo) toast.error('Erro ao simular o adiantamento. Tente novamente.'); })
                .finally(() => { if (ativo) setLoading(false); });
        }, 250);
        return () => { ativo = false; clearTimeout(timer); };
    }, [negotiation.id, installments]);

    const max = preview?.maxInstallments ?? 0;
    const quote = preview?.quote ?? null;
    const primeiraCoberta = preview?.charges[0]?.dueDate;
    const dataMaxima = primeiraCoberta ? diaAnterior(primeiraCoberta) : undefined;
    const quantidadeInvalida = installments < 1 || installments > max;
    const dataInvalida = !dueDate || dueDate < hojeIso() || (dataMaxima !== undefined && dueDate > dataMaxima);

    const handleCreate = async () => {
        if (creating || quantidadeInvalida || dataInvalida || !quote) return;
        setCreating(true);
        try {
            await billingService.createAdvance(negotiation.id, { installments, method, dueDate });
            toast.success(`Adiantamento gerado: ${formatCurrency(quote.amountBrl)} (${installments} parcela(s)).`);
            auditService.create({
                action: 'Gerar Adiantamento de Parcelas',
                module: 'negociações',
                entityId: negotiation.id,
                details: `${installments} parcela(s), valor de face ${formatCurrency(quote.faceValueBrl)}, desconto ${quote.discountPercent}% (${formatCurrency(quote.discountBrl)}), a pagar ${formatCurrency(quote.amountBrl)} via ${method}`,
            });
            onCreated();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Erro ao gerar o adiantamento. Tente novamente.');
        } finally {
            setCreating(false);
        }
    };

    return (
        <div className="p-6 border-b bg-light-200">
            <div className="mb-4">
                <h3 className="text-text-primary">Adiantar parcelas</h3>
                <p className="text-text-secondary text-body-md mt-1">
                    Adianta as últimas parcelas pendentes com {preview?.discountPercent ?? 5}% de desconto. As parcelas só são
                    canceladas quando o adiantamento for pago; até lá continuam valendo.
                </p>
            </div>

            {preview?.pendingAdvance ? (
                <p className="text-status-orange text-body-md bg-white rounded-sm border border-light-400 p-4">
                    Já existe um adiantamento de {formatCurrency(preview.pendingAdvance.amount)} aguardando pagamento
                    (vencimento {formatDateOnly(preview.pendingAdvance.dueDate)}). Cancele essa cobrança na tabela abaixo ou
                    espere o pagamento antes de gerar outro.
                </p>
            ) : !loading && max === 0 ? (
                <p className="text-text-secondary text-body-md bg-white rounded-sm border border-light-400 p-4">
                    Esta negociação não tem parcelas pendentes a vencer que possam ser adiantadas. Entrada, parcelas vencidas,
                    assinatura PayPal e cartão parcelado na operadora ficam de fora.
                </p>
            ) : (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-white rounded-sm border border-light-400 p-4">
                        <FloatingLabelInput
                            label={`Parcelas a adiantar (máx. ${max})`}
                            type="number"
                            min="1"
                            max={String(max)}
                            value={installments}
                            onChange={(e) => setInstallments(Math.trunc(Number(e.target.value)) || 0)}
                            error={max > 0 && quantidadeInvalida ? `Escolha de 1 a ${max}.` : undefined}
                        />
                        <div>
                            <span className="block text-text-secondary text-caption mb-1">Forma de pagamento</span>
                            <div className="flex gap-2" role="radiogroup" aria-label="Forma de pagamento do adiantamento">
                                {METHOD_OPTIONS.map((opt) => (
                                    <Button
                                        key={opt.value}
                                        variant={method === opt.value ? 'primary' : 'outline'}
                                        role="radio"
                                        aria-checked={method === opt.value}
                                        onClick={() => setMethod(opt.value)}
                                    >
                                        {opt.label}
                                    </Button>
                                ))}
                            </div>
                        </div>
                        <DatePicker
                            label="Vencimento do adiantamento"
                            value={dueDate}
                            onChange={setDueDate}
                            min={hojeIso()}
                            max={dataMaxima}
                            error={dueDate && dataInvalida ? 'Tem de ser a partir de hoje e antes da primeira parcela adiantada.' : undefined}
                        />
                    </div>

                    {quote && preview && preview.charges.length > 0 && (
                        <div className="mt-4 bg-white rounded-sm border border-light-400 overflow-x-auto">
                            <table className="w-full text-body-md">
                                <thead className="border-b border-light-400">
                                    <tr>
                                        <th className="px-4 py-2 text-left text-text-secondary text-label-bold uppercase tracking-wider">Parcela adiantada</th>
                                        <th className="px-4 py-2 text-left text-text-secondary text-label-bold uppercase tracking-wider">Vencimento</th>
                                        <th className="px-4 py-2 text-right text-text-secondary text-label-bold uppercase tracking-wider">Valor</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-light-400">
                                    {preview.charges.map((c) => (
                                        <tr key={c.id}>
                                            <td className="px-4 py-2 text-text-primary">{c.method === 'BOLETO' ? 'Boleto' : c.method} · #{c.id.slice(0, 8)}</td>
                                            <td className="px-4 py-2 text-text-primary">{formatDateOnly(c.dueDate)}</td>
                                            <td className="px-4 py-2 text-right text-text-primary tabular-nums">{formatCurrency(c.amountBrl)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="border-t border-light-400">
                                    <tr>
                                        <td colSpan={2} className="px-4 py-2 text-text-secondary">Valor de face</td>
                                        <td className="px-4 py-2 text-right tabular-nums">{formatCurrency(quote.faceValueBrl)}</td>
                                    </tr>
                                    <tr>
                                        <td colSpan={2} className="px-4 py-2 text-text-secondary">Desconto de antecipação ({quote.discountPercent}%)</td>
                                        <td className="px-4 py-2 text-right tabular-nums text-status-green">− {formatCurrency(quote.discountBrl)}</td>
                                    </tr>
                                    <tr>
                                        <td colSpan={2} className="px-4 py-2 text-text-primary text-label-bold">Valor a pagar</td>
                                        <td className="px-4 py-2 text-right tabular-nums text-label-bold">{formatCurrency(quote.amountBrl)}</td>
                                    </tr>
                                    {preview.remainingBalance != null && (
                                        <tr>
                                            <td colSpan={2} className="px-4 py-2 text-text-secondary">Saldo devedor depois do pagamento</td>
                                            <td className="px-4 py-2 text-right tabular-nums text-text-secondary">
                                                {formatCurrency(Math.max(0, preview.remainingBalance - quote.faceValueBrl))}
                                            </td>
                                        </tr>
                                    )}
                                </tfoot>
                            </table>
                        </div>
                    )}
                </>
            )}

            <div className="flex justify-end gap-3 mt-4">
                <Button variant="outline" icon={X} onClick={onCancel} disabled={creating}>
                    Fechar
                </Button>
                {!preview?.pendingAdvance && max > 0 && (
                    <Button
                        variant="primary"
                        icon={FastForward}
                        onClick={handleCreate}
                        disabled={creating || loading || quantidadeInvalida || dataInvalida || !quote}
                    >
                        {creating ? 'Gerando adiantamento...' : 'Gerar cobrança do adiantamento'}
                    </Button>
                )}
            </div>
        </div>
    );
}
