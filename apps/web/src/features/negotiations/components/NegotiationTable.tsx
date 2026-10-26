'use client';

import { Negotiation, Customer } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils/formatters';
import { Eye, Link, ChevronLeft, ChevronRight, Trash2, RotateCcw, Check, X as XIcon, Ban } from 'lucide-react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { TableFrame, TableColumn } from '@/components/layout/PageShell';
import { requiresInstallmentsApproval } from '@/features/negotiations/utils/installments-approval';

// Status (em minúsculas, como o frontend usa) que o backend aceita encerrar —
// espelha CLOSEABLE_STATUSES de negotiation-status.ts. Negociação já concluída ou
// cancelada não pode ser encerrada de novo.
const CLOSEABLE_STATUSES = ['pendente', 'em_andamento', 'acordado'];

interface NegotiationTableProps {
    negotiations: Negotiation[];
    customers: Customer[];
    currentPage: number;
    itemsPerPage: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (perPage: number) => void;
    onViewCustomer: (customerId: string) => void;
    onViewPaymentLinks?: (customerId: string, negotiationId: string) => void;
    // Uma tela em modo normal passa onDelete (mostra o ícone de lixeira); a tela de
    // negociações descartadas passa onRestore (mostra o ícone de restaurar) — nunca
    // os dois ao mesmo tempo.
    onDelete?: (negotiation: Negotiation) => void;
    onRestore?: (negotiation: Negotiation) => void;
    /**
     * Encerrar a negociação com motivo (PUT /negotiations/:id/close). Só passado
     * para ADMIN/DEV/MANAGER, e o botão só aparece em negociações que ainda não
     * terminaram — o backend recusa as demais (ver CLOSEABLE_STATUSES).
     */
    onClose?: (negotiation: Negotiation) => void;
    // Só passados pela aba "Aguardando aprovação de desconto" (MANAGER/DEV/ADMIN) —
    // ver Negotiations.tsx. Os botões só aparecem quando discountApprovalStatus=PENDING.
    onApproveDiscount?: (negotiation: Negotiation) => void;
    onRejectDiscount?: (negotiation: Negotiation) => void;
    /** Barra de busca/filtros renderizada dentro do card da tabela. */
    filtersSlot?: React.ReactNode;
}

function getStatusInfo(status: string): { label: string; variant: BadgeVariant } {
    const statusMap: Record<string, { label: string; variant: BadgeVariant }> = {
        pendente: { label: 'Pendente', variant: 'warning' },
        em_andamento: { label: 'Em Andamento', variant: 'info' },
        acordado: { label: 'Acordado', variant: 'purple' },
        cancelado: { label: 'Cancelado', variant: 'danger' },
        concluido: { label: 'Concluído', variant: 'success' },
    };
    return statusMap[status] || { label: status, variant: 'default' };
}

/**
 * A coluna "Valor da Negociação" mostra o valor NEGOCIADO (`proposedAmount`), não o
 * original.
 *
 * Antes mostrava `originalAmount` enquanto Restante e Progresso eram calculados sobre
 * `proposedAmount` — bases diferentes na mesma linha. O resultado visível era linha
 * que não fecha: "Valor R$ 1.000, Recuperado R$ 0, Restante R$ 200". Agora
 * Valor − Recuperado = Restante, e Progresso = Recuperado / Valor.
 *
 * O valor original não se perde: vai como segunda linha da mesma célula, que é onde
 * ele pertence — contexto, não a base do cálculo.
 */
function calculateValues(negotiation: Negotiation) {
    const valorOriginal = negotiation.originalAmount ?? 0;
    const valorNegociado = negotiation.proposedAmount ?? 0;
    const valorRecuperado = negotiation.amountRecovered || 0;
    const saldoRemanescente = negotiation.remainingBalance ?? (valorNegociado - valorRecuperado);
    const percentualPago = valorNegociado > 0
        ? (valorRecuperado / valorNegociado) * 100
        : 0;
    return { valorOriginal, valorNegociado, valorRecuperado, saldoRemanescente, percentualPago };
}

// Larguras explícitas: o TableFrame usa table-fixed nas duas tabelas (cabeçalho e
// corpo) para elas alinharem. "Cliente" fica sem width e absorve a sobra — a célula
// tem duas linhas (nome + e-mail) e é o texto que mais varia.
// Status precisa de 150px porque a célula pode empilhar duas badges (o status e
// "Desconto pendente").
// A soma das larguras fixas tem de deixar espaço para "Cliente", que é a coluna
// elástica. Somava 1170px e, com o menu aberto numa tela de 1600px (~1205px úteis),
// sobravam 35px para o nome do cliente: o cabeçalho "Cliente" desaparecia e o nome
// ia escrever POR CIMA da coluna de valor. Agora somam 965px, deixando ~240px em
// 1600px — e abaixo disso o card rola na horizontal (ver minWidth no TableFrame).
const NEGOTIATION_COLUMNS: TableColumn[] = [
    // 180px: a célula pode empilhar duas etiquetas, e "Desconto pendente" é larga.
    { label: 'Status', width: '215px' },
    { label: 'Data', width: '105px' },
    { label: 'Cliente' },
    { label: 'Valor da Negociação', width: '150px' },
    { label: 'Recuperado', width: '125px' },
    { label: 'Restante', width: '125px' },
    { label: 'Progresso', width: '140px' },
    // 140px com os ícones quebrando em duas linhas (flex-wrap na célula). Cheguei a
    // pôr 210px para caber os seis ícones possíveis numa linha só — ver, links,
    // encerrar, descartar, aprovar e rejeitar desconto —, mas nem 210 bastava (seis
    // ícones medem ~232px) e a largura roubada matava a coluna Cliente.
    { label: 'Ações', width: '170px', className: 'text-center' },
];

export function NegotiationTable({
    negotiations,
    customers,
    currentPage,
    itemsPerPage,
    onPageChange,
    onItemsPerPageChange,
    onViewCustomer,
    onViewPaymentLinks,
    onDelete,
    onRestore,
    onClose,
    onApproveDiscount,
    onRejectDiscount,
    filtersSlot,
}: NegotiationTableProps) {
    const totalPages = Math.ceil(negotiations.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const currentNegotiations = negotiations.slice(startIndex, startIndex + itemsPerPage);

    // Busca + contagem + itens por página entram como `toolbar` do TableFrame, ou
    // seja, DENTRO do mesmo card da tabela. Ver PageShell.
    const toolbar = (
        <>
            {filtersSlot}
            <div className="flex items-center justify-between border-t border-light-400 px-4 py-3">
                <p className="text-text-secondary">
                    Exibindo <span className="text-body-md-semi text-text-primary">{currentNegotiations.length}</span> de{' '}
                    <span className="text-body-md-semi text-text-primary">{negotiations.length}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2">
                    <label className="text-text-secondary text-body-md">Itens por página:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => { onItemsPerPageChange(Number(e.target.value)); onPageChange(1); }}
                        className="px-3 py-1.5 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent"
                    >
                        <option value={10}>10</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                    </select>
                </div>
            </div>
        </>
    );

    // h-full flex flex-col: o pai entrega este componente num flex item
    // `flex-1 min-h-0`. Busca, contagem e paginação ficam fixas; só a tabela rola.
    return (
        <div className="h-full flex flex-col">
            {/* minWidth = 965px das colunas fixas + ~215px de mínimo para Cliente. */}
            <TableFrame columns={NEGOTIATION_COLUMNS} toolbar={toolbar} minWidth="1250px" className="mb-4">
                        <tbody className="divide-y divide-light-400">
                            {currentNegotiations.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-6 py-8 text-center text-text-secondary">
                                        Nenhuma negociação encontrada
                                    </td>
                                </tr>
                            ) : (
                                currentNegotiations.map((negotiation) => {
                                    const customer = customers.find(c => c.id === negotiation.customerId);
                                    const statusInfo = getStatusInfo(negotiation.status);
                                    const values = calculateValues(negotiation);
                                    return (
                                        // [&>td]:align-top — a célula de Status pode empilhar DUAS etiquetas
                                        // ("Pendente" + "Desconto pendente"), e com as células centralizadas
                                        // verticalmente a data e os valores caíam no VÃO entre as duas,
                                        // alinhados com nenhuma. Pelo topo, a primeira linha de cada célula
                                        // alinha com a primeira etiqueta.
                                        <tr key={negotiation.id} className="hover:bg-light-200 [&>td]:align-top">
                                            <td className="px-6 py-4">
                                                <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                                                {negotiation.discountApprovalStatus === 'PENDING' && (
                                                    <Badge variant="warning" className="mt-1 flex w-fit">
                                                        {requiresInstallmentsApproval(negotiation.plannedInstallments)
                                                            ? `Aprovação pendente (${negotiation.plannedInstallments}x)`
                                                            : 'Desconto pendente'}
                                                    </Badge>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-text-primary">{formatDate(negotiation.createdAt)}</td>
                                            {/* truncate nas duas linhas: nome e e-mail não têm por que
                                                transbordar para a coluna vizinha quando a tela aperta —
                                                o valor inteiro fica no title. */}
                                            <td className="px-6 py-4">
                                                <p className="text-text-primary truncate" title={customer?.name || undefined}>{customer?.name || 'N/A'}</p>
                                                <p className="text-text-secondary text-caption truncate" title={customer?.email || undefined}>{customer?.email || ''}</p>
                                            </td>
                                            <td className="px-6 py-4">
                                                <p className="text-text-primary">{formatCurrency(values.valorNegociado)}</p>
                                                {/* Só mostra o original quando ele difere — repetir o mesmo
                                                    número duas vezes seria ruído. */}
                                                {values.valorOriginal > 0 && values.valorOriginal !== values.valorNegociado && (
                                                    <p className="text-text-secondary text-caption">
                                                        original: {formatCurrency(values.valorOriginal)}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-status-green">{formatCurrency(values.valorRecuperado)}</td>
                                            <td className="px-6 py-4 text-text-primary">{formatCurrency(values.saldoRemanescente)}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="flex-1 bg-light-400 rounded-full h-2 overflow-hidden">
                                                        <div
                                                            className="bg-brand h-full transition-all"
                                                            style={{ width: `${Math.min(values.percentualPago, 100)}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-caption text-text-secondary min-w-[45px]">
                                                        {values.percentualPago.toFixed(1)}%
                                                    </span>
                                                </div>
                                            </td>
                                            {/* px-3 e não px-6: com o padding cheio faltavam DOIS pixels
                                                para os quatro ícones do caso comum (ver, links, encerrar,
                                                descartar) caberem numa linha, e eles quebravam 2+2 — a
                                                lixeira sozinha embaixo. */}
                                            <td className="px-3 py-4">
                                                {/* flex-wrap: no caso de desconto pendente são seis ícones,
                                                    e eles quebram para a segunda linha em vez de vazar
                                                    para fora da coluna. */}
                                                <div className="flex flex-wrap items-center justify-center gap-1">
                                                    <button
                                                        onClick={() => onViewCustomer(negotiation.customerId)}
                                                        className="p-1.5 text-brand hover:bg-brand/10 rounded-sm"
                                                        title="Ver Perfil"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    {onViewPaymentLinks && (
                                                        <button
                                                            onClick={() => onViewPaymentLinks(negotiation.customerId, negotiation.id)}
                                                            className="p-1.5 text-brand hover:bg-brand/10 rounded-sm"
                                                            title="Ver Links"
                                                        >
                                                            <Link className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {/* Encerrar só faz sentido em negociação que ainda não
                                                        terminou — o backend recusa CANCELLED/COMPLETED
                                                        (ver CLOSEABLE_STATUSES). */}
                                                    {onClose && CLOSEABLE_STATUSES.includes(negotiation.status) && (
                                                        <button
                                                            onClick={() => onClose(negotiation)}
                                                            className="p-1.5 text-black hover:bg-light-200 rounded-sm"
                                                            title="Encerrar negociação"
                                                        >
                                                            <Ban className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {onDelete && (
                                                        <button
                                                            onClick={() => onDelete(negotiation)}
                                                            className="p-1.5 text-black hover:bg-light-200 rounded-sm"
                                                            title="Descartar negociação"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {onRestore && (
                                                        <button
                                                            onClick={() => onRestore(negotiation)}
                                                            className="p-1.5 text-black hover:bg-light-200 rounded-sm"
                                                            title="Restaurar negociação"
                                                        >
                                                            <RotateCcw className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {negotiation.discountApprovalStatus === 'PENDING' && onApproveDiscount && (
                                                        <button
                                                            onClick={() => onApproveDiscount(negotiation)}
                                                            className="p-1.5 text-black hover:bg-light-200 rounded-sm"
                                                            title={requiresInstallmentsApproval(negotiation.plannedInstallments) ? 'Aprovar negociação' : 'Aprovar desconto'}
                                                        >
                                                            <Check className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {negotiation.discountApprovalStatus === 'PENDING' && onRejectDiscount && (
                                                        <button
                                                            onClick={() => onRejectDiscount(negotiation)}
                                                            className="p-1.5 text-black hover:bg-light-200 rounded-sm"
                                                            title={requiresInstallmentsApproval(negotiation.plannedInstallments) ? 'Rejeitar negociação' : 'Rejeitar desconto'}
                                                        >
                                                            <XIcon className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
            </TableFrame>

            {totalPages > 1 && (
                <div className="shrink-0 flex items-center justify-center gap-2">
                    <button
                        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum: number;
                        if (totalPages <= 5) {
                            pageNum = i + 1;
                        } else if (currentPage <= 3) {
                            pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                            pageNum = totalPages - 4 + i;
                        } else {
                            pageNum = currentPage - 2 + i;
                        }
                        return (
                            <button
                                key={pageNum}
                                onClick={() => onPageChange(pageNum)}
                                className={`px-4 py-2 border-2 rounded-sm ${
                                    currentPage === pageNum
                                        ? 'bg-black text-white border-black'
                                        : 'border-light-400 hover:bg-light-200 text-text-primary'
                                }`}
                            >
                                {pageNum}
                            </button>
                        );
                    })}
                    <button
                        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 border-2 border-light-400 rounded-sm hover:bg-light-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </div>
    );
}
