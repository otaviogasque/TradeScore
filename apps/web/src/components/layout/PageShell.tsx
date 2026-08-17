'use client';

import { useRef } from 'react';
import { cn } from '@/lib/utils/cn';

/**
 * Primitivos das telas de listagem: a página trava na altura do viewport e só o
 * conteúdo do card rola.
 *
 * Por que funciona: o <main> do dashboard layout é `flex-1` dentro de um
 * contêiner `h-screen`, logo tem altura definida — então `h-full` aqui resolve
 * para a altura exata da viewport em vez de crescer com o conteúdo (o que
 * `min-h-screen` fazia, empurrando a barra de rolagem do navegador).
 *
 * O `min-h-0` que aparece em PageScrollCard/PageScrollArea não é decoração: flex
 * item tem `min-height: auto` por padrão, ou seja, nunca encolhe abaixo da altura
 * do próprio conteúdo. Sem ele a tabela empurra o card para fora da tela em vez
 * de rolar, e a página volta a ter scroll — é o erro clássico deste layout.
 *
 * Estes primitivos existem para a regra não ser recopiada em cada listagem;
 * telas de detalhe e formulário (CustomerDetail, CreateNegotiation, Dashboard)
 * seguem rolando a página inteira, que é o comportamento certo lá.
 */

/** Raiz da página: altura travada, sem scroll próprio. */
export function PageShell({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn('h-full flex flex-col overflow-hidden p-4 md:p-6 lg:p-8 bg-light-200', className)}>
            {children}
        </div>
    );
}

/** Faixa que NÃO rola: título, filtros, barra de resultados/paginação. */
export function PageBar({ children, className }: { children: React.ReactNode; className?: string }) {
    return <div className={cn('shrink-0', className)}>{children}</div>;
}

/**
 * Card que ocupa a altura restante; o conteúdo rola dentro dele.
 *
 * `footer` fica ANCORADO no rodapé do card, fora da área de rolagem — é onde vai
 * a paginação quando ela pertence ao card (Auditoria) em vez de ficar acima dele
 * (Formas de Pagamento, Usuários).
 */
export function PageScrollCard({
    children,
    footer,
    className,
}: {
    children: React.ReactNode;
    footer?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('flex-1 min-h-0 flex flex-col bg-white rounded-sm border-2 border-light-400 overflow-hidden', className)}>
            <div className="flex-1 min-h-0 overflow-auto">{children}</div>
            {footer && <div className="shrink-0 border-t border-light-400">{footer}</div>}
        </div>
    );
}

/** Área rolável sem moldura de card — para listas de cards no mobile. */
export function PageScrollArea({ children, className }: { children: React.ReactNode; className?: string }) {
    return <div className={cn('flex-1 min-h-0 overflow-auto', className)}>{children}</div>;
}

export interface TableColumn {
    label: React.ReactNode;
    /** Largura fixa (ex.: '120px'). Deixe vazio na coluna que deve absorver a sobra. */
    width?: string;
    /** Classes extras do <th> — normalmente só o alinhamento. */
    className?: string;
}

/**
 * Tabela com faixa de títulos FORA da área de rolagem.
 *
 * Por que duas <table>: com `thead` sticky dentro do contêiner que rola, a barra
 * de rolagem pertence a esse contêiner e portanto cobre também a altura do
 * cabeçalho. Para a barra começar abaixo dos títulos, eles têm de estar num
 * elemento que não rola — e duas tabelas separadas é a única forma de conseguir
 * isso sem JS.
 *
 * O alinhamento entre as duas depende de `table-fixed` + o MESMO <colgroup> nas
 * duas: com layout automático cada tabela calcularia larguras pelo próprio
 * conteúdo e as colunas sairiam desalinhadas. Por isso `columns` exige largura
 * explícita — exceto em uma, que fica sem `width` e absorve a sobra.
 *
 * `scrollbar-gutter: stable` nos dois contêineres reserva a mesma calha nos dois,
 * senão o corpo (que tem barra) fica ~15px mais estreito que o cabeçalho (que
 * não tem) e as colunas deslocam.
 */
export function TableFrame({
    columns,
    children,
    toolbar,
    footer,
    className,
    headCellClassName = 'px-6 py-3',
    minWidth,
}: {
    columns: TableColumn[];
    /** Conteúdo do <tbody>. */
    children: React.ReactNode;
    /**
     * Faixa fixa no TOPO do card, acima dos títulos das colunas — busca, contagem
     * de resultados, itens por página. Fica dentro do mesmo card que a tabela: com
     * a tela de altura travada, cada card extra acima rouba altura do corpo da
     * tabela, e um painel que expande fora dela (filtros avançados) esmaga a lista.
     */
    toolbar?: React.ReactNode;
    /** Ancorado no rodapé do card, fora da área de rolagem (paginação). */
    footer?: React.ReactNode;
    className?: string;
    /**
     * Padding das células do cabeçalho. Precisa casar com o padding horizontal
     * usado nos <td> do corpo, senão o texto do título e o da célula ficam com
     * margens esquerdas diferentes (as colunas alinham pelo colgroup, o texto não).
     */
    headCellClassName?: string;
    /**
     * Largura mínima da tabela (ex.: '1220px'). Abaixo dela o card rola na
     * horizontal em vez de comprimir as colunas.
     *
     * Existe porque `table-fixed` distribui o espaço que TEM, não o que a tabela
     * precisa: quando a soma das larguras fixas passa do disponível, a coluna sem
     * width vai a zero e some da tela. Numa listagem de cobrança isso apagava
     * justamente a coluna do nome. Some as larguras fixas da tela + um mínimo
     * confortável para a coluna elástica e passe aqui.
     */
    minWidth?: string;
}) {
    // O cabeçalho vive numa <table> separada do corpo (ver o comentário do
    // componente). Com rolagem horizontal, os dois têm de andar juntos, senão os
    // títulos ficam parados enquanto as células deslizam.
    const cabecalhoRef = useRef<HTMLDivElement>(null);
    const sincronizarRolagem = (e: React.UIEvent<HTMLDivElement>) => {
        if (cabecalhoRef.current) cabecalhoRef.current.scrollLeft = e.currentTarget.scrollLeft;
    };

    const colgroup = (
        <colgroup>
            {columns.map((c, i) => (
                <col key={i} style={c.width ? { width: c.width } : undefined} />
            ))}
        </colgroup>
    );

    return (
        <div className={cn('flex-1 min-h-0 flex flex-col bg-white rounded-sm border-2 border-light-400 overflow-hidden', className)}>
            {toolbar && <div className="shrink-0 border-b border-light-400">{toolbar}</div>}
            {/* Fundo e borda no contêiner, não nas células: a calha reservada pelo
                scrollbar-gutter fica FORA da <table>, então pintar só o <th>
                deixaria um vão branco na ponta direita da faixa de títulos. */}
            <div ref={cabecalhoRef} className="shrink-0 overflow-hidden bg-light-200 border-b border-light-400 [scrollbar-gutter:stable]">
                <table className="w-full table-fixed text-body-md" style={minWidth ? { minWidth } : undefined}>
                    {colgroup}
                    <thead>
                        <tr>
                            {columns.map((c, i) => (
                                <th
                                    key={i}
                                    className={cn(
                                        // overflow-hidden: quando a soma das larguras fixas passa do
                                        // espaço disponível (tela estreita, menu aberto), a coluna sem
                                        // width vai a zero e o título dela transbordava POR CIMA do
                                        // título vizinho — era o "NOME DO ALUNO" escrito sobre "EMAIL".
                                        // Cortar é feio, sobrepor é ilegível. As larguras de cada tela
                                        // é que precisam somar menos que o espaço real; isto aqui é a
                                        // rede de proteção para quando não somarem.
                                        'th-static overflow-hidden text-text-secondary text-label-bold uppercase tracking-wider',
                                        headCellClassName,
                                        c.className ?? 'text-left',
                                    )}
                                >
                                    {c.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                </table>
            </div>
            <div className="flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable]" onScroll={sincronizarRolagem}>
                <table className="w-full table-fixed text-body-md" style={minWidth ? { minWidth } : undefined}>
                    {colgroup}
                    {children}
                </table>
            </div>
            {footer && <div className="shrink-0 border-t border-light-400">{footer}</div>}
        </div>
    );
}
