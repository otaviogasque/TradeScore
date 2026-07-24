'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Edit2, Trash2, RotateCcw } from 'lucide-react';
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

const STATUS_COLORS: Record<string, string> = {
    OPEN: 'bg-red-100 text-red-800',
    IN_NEGOTIATION: 'bg-yellow-100 text-yellow-800',
    PARTIALLY_PAID: 'bg-blue-100 text-blue-800',
    PAID: 'bg-green-100 text-green-800',
    WRITTEN_OFF: 'bg-gray-100 text-gray-800',
    CANCELLED: 'bg-gray-100 text-gray-800',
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
        <div className="bg-white rounded-lg shadow mb-6">
            <div className="p-4 md:p-6 flex items-center justify-between hover:bg-gray-50 transition-colors">
                <button
                    onClick={() => setShowSection(!showSection)}
                    className="flex-1 flex items-center gap-2 text-left"
                >
                    <h2 className="text-gray-900 text-[18px] md:text-[20px] font-semibold">Títulos</h2>
                    {showSection ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
                {canViewDiscarded && (
                    <button
                        onClick={(e) => { e.stopPropagation(); handleToggleDiscarded(); }}
                        className="text-[#0066ff] hover:underline text-sm shrink-0"
                    >
                        {showDiscarded ? 'Ver títulos ativos' : 'Ver dívidas descartadas'}
                    </button>
                )}
            </div>

            {showSection && (
                <div className="divide-y divide-gray-200 border-t">
                    {visibleTitles.length === 0 ? (
                        <p className="p-6 text-center text-gray-500 text-sm">
                            {loadingDiscarded ? 'Carregando...' : showDiscarded ? 'Nenhuma dívida descartada.' : 'Nenhum título cadastrado.'}
                        </p>
                    ) : (
                        visibleTitles.map(title => (
                            <div key={title.id} className="p-4 md:p-6 flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-gray-900">{title.description || `Título #${title.id.slice(0, 8)}`}</p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className={`whitespace-nowrap px-2 py-1 rounded-full text-xs ${STATUS_COLORS[title.status] ?? 'bg-gray-100 text-gray-800'}`}>
                                            {STATUS_LABELS[title.status] ?? title.status}
                                        </span>
                                        <span className="text-gray-500 text-xs">{title.totalInstallments}x</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <p className="text-gray-900">{formatCurrency(title.totalAmount ?? 0)}</p>
                                    {showDiscarded ? (
                                        <button
                                            onClick={() => handleRestore(title.id)}
                                            className="inline-flex items-center gap-2 px-3 py-2 text-blue-600 hover:bg-blue-50 rounded-md transition-colors text-sm"
                                            title="Restaurar dívida"
                                        >
                                            <RotateCcw className="w-4 h-4" /> Restaurar
                                        </button>
                                    ) : (
                                        <>
                                            {canEdit && (
                                                <button
                                                    onClick={() => onEdit(title)}
                                                    className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                                    title="Editar dívida"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button
                                                    onClick={() => onDelete(title.id)}
                                                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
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
