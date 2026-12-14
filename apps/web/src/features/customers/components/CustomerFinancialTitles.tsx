'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Edit2, Trash2, RotateCcw } from 'lucide-react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { platformOfPaymentMethod } from '../utils/collection-platform';
import { FinancialTitle } from '@/features/customers/types/customer.types';
import { formatCurrency } from '@/lib/utils/formatters';
import { financialTitlesService } from '@/features/customers/services/financial-titles.service';

const STATUS_LABELS: Record<string, string> = {
    OPEN: 'Aberto',
    IN_NEGOTIATION: 'Em Negociação',
    PARTIALLY_PAID: 'Parcialmente Pago',
    PAID: 'Pago',
    WRITTEN_OFF: 'Baixado',
    CANCELLED: 'Cancelado',
};

const STATUS_VARIANTS: Record<string, BadgeVariant> = {
    OPEN: 'danger',
    IN_NEGOTIATION: 'warning',
    PARTIALLY_PAID: 'info',
    PAID: 'success',
    WRITTEN_OFF: 'default',
    CANCELLED: 'default',
};

interface CustomerFinancialTitlesProps {
    customerId: string;
    titles: FinancialTitle[];
    canEdit: boolean;
    canDelete: boolean;
    canViewDiscarded: boolean;
    onEdit: (title: FinancialTitle) => void;
    onDelete: (id: string) => void;
    onRestore: (id: string) => Promise<boolean>;
}

export function CustomerFinancialTitles({
    customerId,
    titles,
    canEdit,
    canDelete,
    canViewDiscarded,
    onEdit,
    onDelete,
    onRestore,
}: CustomerFinancialTitlesProps) {
    const [showSection, setShowSection] = useState(true);
    const [showDiscarded, setShowDiscarded] = useState(false);
    const [discardedTitles, setDiscardedTitles] = useState<FinancialTitle[]>([]);
    const [loadingDiscarded, setLoadingDiscarded] = useState(false);

    if (titles.length === 0 && !canViewDiscarded) return null;

    const handleToggleDiscarded = async () => {
        if (!showDiscarded) {
            setLoadingDiscarded(true);
            try {
                const data: FinancialTitle[] = await financialTitlesService.listDiscarded({ customerId });
                setDiscardedTitles(data);
            } catch {
                setDiscardedTitles([]);
            } finally {
                setLoadingDiscarded(false);
            }
        }
        setShowDiscarded(!showDiscarded);
    };

    const handleRestore = async (id: string) => {
        const success = await onRestore(id);
        if (success) setDiscardedTitles(prev => prev.filter(t => t.id !== id));
    };

    const visibleTitles = showDiscarded ? discardedTitles : titles;

    return (
        <div className="bg-white rounded-sm border-2 border-light-400 mb-6">
            <div className="p-4 md:p-6 flex items-center justify-between hover:bg-light-200 transition-colors">
                <button
                    onClick={() => setShowSection(!showSection)}
                    className="flex-1 flex items-center gap-2 text-left"
                >
                    <h2 className="text-text-primary text-title-md md:text-title-lg">Títulos</h2>
                    {showSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {canViewDiscarded && (
                    <button
                        onClick={(e) => { e.stopPropagation(); handleToggleDiscarded(); }}
                        className="text-brand hover:underline text-body-md shrink-0"
                    >
                        {showDiscarded ? 'Ver títulos ativos' : 'Ver dívidas descartadas'}
                    </button>
                )}
            </div>

            {showSection && (
                <div className="divide-y divide-light-400 border-t">
                    {visibleTitles.length === 0 ? (
                        <p className="p-6 text-center text-text-secondary text-body-md">
                            {loadingDiscarded ? 'Carregando...' : showDiscarded ? 'Nenhuma dívida descartada.' : 'Nenhum título cadastrado.'}
                        </p>
                    ) : (
                        visibleTitles.map(title => (
                            <div key={title.id} className="p-4 md:p-6 flex items-center justify-between gap-4">
                                <div>
                                    {/* Produto da dívida: o digitado no cadastro ou, nos títulos do
                                        BigQuery, o centro de custo — mesma regra de productOfTitle na
                                        API. Antes só olhava description, vazia em todo título
                                        sincronizado, e o aluno não dizia de qual produto era a dívida. */}
                                    <p className="text-text-primary">
                                        {title.description?.trim() || title.costCenter?.trim() || `Título #${title.id.slice(0, 8)}`}
                                    </p>
                                    {title.unit && <p className="text-text-secondary text-caption">{title.unit}</p>}
                                    {platformOfPaymentMethod(title.paymentMethod) && (
                                        <Badge variant="purple" className="mt-1">Cobrada pela {platformOfPaymentMethod(title.paymentMethod)}</Badge>
                                    )}
                                    <div className="flex items-center gap-2 mt-1">
                                        <Badge variant={title.paymentInReview ? 'warning' : STATUS_VARIANTS[title.status] ?? 'default'}>
                                            {title.paymentInReview ? 'Pagamento em análise' : STATUS_LABELS[title.status] ?? title.status}
                                        </Badge>
                                        <span className="text-text-secondary text-caption">{title.totalInstallments}x</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <p className="text-text-primary">{formatCurrency(title.totalAmount ?? 0)}</p>
                                    {showDiscarded ? (
                                        <button
                                            onClick={() => handleRestore(title.id)}
                                            className="inline-flex items-center gap-2 px-3 py-2 text-brand hover:bg-brand/10 rounded-sm transition-colors text-body-md"
                                            title="Restaurar dívida"
                                        >
                                            <RotateCcw className="w-4 h-4" /> Restaurar
                                        </button>
                                    ) : (
                                        <>
                                            {canEdit && (
                                                <button
                                                    onClick={() => onEdit(title)}
                                                    className="p-2 text-text-secondary hover:bg-light-200 rounded-sm transition-colors"
                                                    title="Editar dívida"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button
                                                    onClick={() => onDelete(title.id)}
                                                    className="p-2 text-black hover:bg-light-200 rounded-sm transition-colors"
                                                    title="Excluir dívida"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}
