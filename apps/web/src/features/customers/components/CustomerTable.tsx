'use client';

import { Eye, Trash2, ChevronLeft, ChevronRight, Ban } from 'lucide-react';
import { Customer } from '@/features/customers/types/customer.types';
import { formatCurrency, formatDate, formatPhone, getStatusVariant, getStatusLabel } from '@/lib/utils/formatters';
import { TableFrame, TableColumn } from '@/components/layout/PageShell';
import { Badge } from '@/components/ui/Badge';
import { PlatformBadges } from './PlatformBadges';
import { productLabel } from '../utils/product-label';

// Produto da dívida embaixo do nome, no mesmo formato do filtro: "0523 Mem
// (Tribo)". Até dois por extenso; o resto vira "+N" (o title mostra todos).
function ProductLine({ customer }: { customer: Customer }) {
    const produtos = (customer.products ?? []).map(p => productLabel(p.name, p.unit));
    if (produtos.length === 0) return null;
    const resto = produtos.length - 2;
    return (
        <p className="text-caption text-text-secondary truncate" title={produtos.join(', ')}>
            {produtos.slice(0, 2).join(', ')}{resto > 0 ? ` +${resto}` : ''}
        </p>
    );
}

// Valor devido à TradeStars. Quem só deve à plataforma tem openAmount zero — ali
// o número que interessa é quanto deve na plataforma, mostrado como tal, para
// "R$ 0,00" não parecer dívida quitada.
function CustomerAmount({ customer }: { customer: Customer }) {
    if (customer.onlyPlatformDebt) {
        return (
            <span className="text-text-secondary" title="Cobrado pela plataforma — fora do valor devido à TradeStars">
                {formatCurrency(customer.platformOpenAmount ?? 0)}{' '}
                <span className="text-caption">na {customer.platforms?.join('/')}</span>
            </span>
        );
    }
    return <>{formatCurrency(customer.openAmount)}</>;
}

interface CustomerTableProps {
    customers: Customer[];
    totalCount: number;
    currentPage: number;
    itemsPerPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (count: number) => void;
    onViewDetails: (customer: Customer) => void;
    getDaysOverdue: (dueDate: string | null) => number;
    onDelete?: (customer: Customer) => void;
    /**
     * Barra de busca/filtros renderizada DENTRO do card da tabela, no topo. Vem de
     * fora porque o estado dos filtros é do Customers, não desta tabela.
     */
    filtersSlot?: React.ReactNode;
}

// Larguras explícitas: o TableFrame usa table-fixed nas duas tabelas para elas
// alinharem. "Nome do Aluno" fica sem width e absorve a sobra.
//
// A soma das larguras fixas tem de deixar espaço para o nome. Antes somava 1255px,
// e num monitor de 1600px sobram ~1220px para o conteúdo (1600 − 316 do menu −
// paddings) — ou seja, sobra NEGATIVA: a coluna do nome ia a zero e o texto vazava
// por cima da coluna de e-mail, exatamente o que se via no cabeçalho
// ("NOME DO ALUNO" sobreposto a "EMAIL").
//
// Agora somam 1045px, deixando ~175px para o nome a 1600px de tela e ~475px a
// 1920px. Status fica em 170px porque a etiqueta mais larga ("Em Negociação")
// mede ~135px e ainda leva 48px de padding da célula.
const CUSTOMER_COLUMNS: TableColumn[] = [
    { label: 'Status Atual', width: '190px' },
    // "Nome", não "Nome do Aluno": é a coluna que absorve a sobra de largura, e o
    // título mais curto é o primeiro a caber quando a tela aperta. O contexto já
    // vem do título da tela ("Gestão de Inadimplentes").
    { label: 'Nome' },
    { label: 'Email', width: '190px' },
    { label: 'Telefone', width: '125px' },
    { label: 'Valor Atualizado', width: '130px' },
    { label: 'Vencido Há', width: '110px' },
    // Sim/Não: tem renegociação no TradeScore que não foi cancelada nem descartada
    // (hasRenegotiation, calculado no backend). +110px no orçamento: minWidth da
    // tabela subiu de 1250px para 1360px.
    { label: 'Renegociação', width: '110px' },
    { label: 'Última Atualização', width: '130px' },
    { label: 'Criado por', width: '120px' },
    { label: 'Ações', width: '95px', className: 'text-center' },
];

export function CustomerTable({
    customers,
    totalCount,
    currentPage,
    itemsPerPage,
    totalPages,
    onPageChange,
    onItemsPerPageChange,
    onViewDetails,
    getDaysOverdue,
    onDelete,
    filtersSlot,
}: CustomerTableProps) {
    // Busca + contagem + itens por página entram como `toolbar` do TableFrame, ou
    // seja, DENTRO do mesmo card da tabela. Antes eram dois cards separados acima
    // dela; com a tela de altura travada, cada um roubava altura da lista.
    const toolbar = (
        <>
            {filtersSlot}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-light-400 px-4 py-3">
                <p className="text-text-secondary text-body-md">
                    Exibindo <span className="text-body-md-semi text-text-primary">{customers.length}</span> de{' '}
                    <span className="text-body-md-semi text-text-primary">{totalCount}</span> resultado(s)
                </p>
                <div className="flex items-center gap-2">
                    <label className="text-text-secondary text-body-md whitespace-nowrap">Itens por página:</label>
                    <select
                        value={itemsPerPage}
                        onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
                        className="px-3 py-1.5 border-2 border-light-400 rounded-sm bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-[#0066ff] focus:border-transparent text-body-md"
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

    // `h-full flex flex-col`: o pai (Customers) entrega este componente dentro de
    // um flex item `flex-1 min-h-0`, então aqui a altura já está definida.
    return (
        <div className="h-full flex flex-col">
            {/* Desktop Table */}
            {/* minWidth = 1045px das colunas fixas + ~155px de mínimo para o nome.
                Abaixo disso o card rola na horizontal, em vez de a coluna do nome ir
                a zero (o que acontecia em telas de 1366px). 1200 e não 1220 para
                caber exatamente numa tela de 1600px com o menu aberto, sem sobrar
                uma barra de rolagem de 15px sem motivo. */}
            <TableFrame columns={CUSTOMER_COLUMNS} toolbar={toolbar} minWidth="1360px" className="hidden lg:flex mb-4">
                        <tbody className="divide-y divide-light-400">
                            {customers.map(customer => (
                                <tr key={customer.id} className="hover:bg-light-200">
                                    <td className="px-6 py-4">
                                        {/* Só dívida de plataforma: o status da TradeStars não se
                                            aplica ("inativo" enganaria) — mostra de quem é a cobrança. */}
                                        {customer.onlyPlatformDebt ? (
                                            <Badge variant="purple">Plataforma</Badge>
                                        ) : (
                                            <Badge variant={getStatusVariant(customer.status)}>
                                                {getStatusLabel(customer.status)}
                                            </Badge>
                                        )}
                                    </td>
                                    {/* Ícone dentro da célula do nome, não coluna nova: esta é a
                                        coluna que absorve a sobra de largura, então o marcador
                                        entra sem mexer no orçamento das colunas fixas — e o nome
                                        corta com reticências em vez de empurrar o vizinho. */}
                                    <td className="px-6 py-4 text-text-primary">
                                        <div className="flex items-center gap-2 min-w-0">
                                            {/* O title vai no span: o ícone do lucide não aceita
                                                essa prop, e sem ela o marcador não explicaria nada. */}
                                            {customer.blacklistedAt && (
                                                <span
                                                    className="shrink-0 inline-flex"
                                                    title={`Na blacklist${customer.blacklistReason ? `: ${customer.blacklistReason}` : ''}`}
                                                >
                                                    <Ban className="w-4 h-4 text-status-red" />
                                                </span>
                                            )}
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="truncate" title={customer.name}>{customer.name}</span>
                                                    <PlatformBadges platforms={customer.platforms} />
                                                </div>
                                                <ProductLine customer={customer} />
                                            </div>
                                        </div>
                                    </td>
                                    {/* truncate: a coluna tem largura fixa (table-fixed) e e-mail não
                                        quebra linha — sem corte, o texto transbordava por cima da
                                        coluna Telefone ("...@exemplo.com.b(71) 92222-1111"). O valor
                                        inteiro fica no title, para quem precisar ler. */}
                                    <td className="px-6 py-4 text-text-secondary truncate" title={customer.email ?? undefined}>{customer.email ?? '—'}</td>
                                    <td className="px-6 py-4 text-text-secondary">{customer.phone ? formatPhone(customer.phone) : '—'}</td>
                                    <td className="px-6 py-4 text-text-primary">
                                        <CustomerAmount customer={customer} />
                                    </td>
                                    <td className="px-6 py-4 text-text-secondary">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</td>
                                    <td className="px-6 py-4">
                                        {customer.hasRenegotiation ? (
                                            <Badge variant="info">Sim</Badge>
                                        ) : (
                                            <span className="text-text-secondary">Não</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-text-secondary">{formatDate(customer.updatedAt)}</td>
                                    <td className="px-6 py-4 text-text-secondary">{customer.createdBy?.name ?? '—'}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-2">
                                            <button
                                                onClick={() => onViewDetails(customer)}
                                                className="p-2 text-brand hover:bg-brand/10 rounded-sm"
                                                title="Abrir Perfil"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            {onDelete && (
                                                <button
                                                    onClick={() => onDelete(customer)}
                                                    className="p-2 text-black hover:bg-light-200 rounded-sm"
                                                    title="Remover"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
            </TableFrame>

            {/* Mobile: a toolbar (busca + contagem) vive no card da tabela, que está
                oculto abaixo de lg — então ela é renderizada aqui de novo, acima da
                lista de cards, que é o que rola no mobile. */}
            <div className="lg:hidden shrink-0 bg-white rounded-sm border-2 border-light-400 mb-4">{toolbar}</div>
            <div className="lg:hidden flex-1 min-h-0 overflow-auto space-y-4 mb-4">
                {customers.map(customer => (
                    <div key={customer.id} className="bg-white rounded-sm border-2 border-light-400 p-4">
                        <div className="flex items-start justify-between mb-3">
                            <div className="flex-1">
                                <h3 className="text-body-md-semi text-text-primary">{customer.name}</h3>
                                <div className="mb-1"><ProductLine customer={customer} /></div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {customer.onlyPlatformDebt ? (
                                        <Badge variant="purple">Plataforma</Badge>
                                    ) : (
                                        <Badge variant={getStatusVariant(customer.status)}>
                                            {getStatusLabel(customer.status)}
                                        </Badge>
                                    )}
                                    <PlatformBadges platforms={customer.platforms} />
                                    {customer.hasRenegotiation && <Badge variant="info">Renegociação</Badge>}
                                    {/* No cartão há espaço para a etiqueta inteira — no celular
                                        não existe hover para revelar o title de um ícone. */}
                                    {customer.blacklistedAt && (
                                        <Badge variant="danger" icon={Ban} title={customer.blacklistReason ?? undefined}>
                                            Blacklist
                                        </Badge>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-1 ml-2">
                                <button
                                    onClick={() => onViewDetails(customer)}
                                    className="p-2 text-brand hover:bg-brand/10 rounded-sm"
                                    title="Abrir Perfil"
                                >
                                    <Eye className="w-5 h-5" />
                                </button>
                                {onDelete && (
                                    <button
                                        onClick={() => onDelete(customer)}
                                        className="p-2 text-black hover:bg-light-200 rounded-sm"
                                        title="Remover"
                                    >
                                        <Trash2 className="w-5 h-5" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="space-y-2 text-body-md">
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Email:</span>
                                <span className="text-text-primary truncate ml-2">{customer.email ?? '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Telefone:</span>
                                <span className="text-text-primary">{customer.phone ? formatPhone(customer.phone) : '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Valor:</span>
                                <span className="text-text-primary text-body-md-semi"><CustomerAmount customer={customer} /></span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Vencido há:</span>
                                <span className="text-text-primary">{getDaysOverdue(customer.oldestOverdueDueDate)} dias</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-text-secondary">Última atualização:</span>
                                <span className="text-text-primary">{formatDate(customer.updatedAt)}</span>
                            </div>
                            {customer.createdBy && (
                                <div className="flex justify-between">
                                    <span className="text-text-secondary">Criado por:</span>
                                    <span className="text-text-primary">{customer.createdBy.name}</span>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Pagination */}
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
                        if (totalPages <= 5) pageNum = i + 1;
                        else if (currentPage <= 3) pageNum = i + 1;
                        else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                        else pageNum = currentPage - 2 + i;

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
