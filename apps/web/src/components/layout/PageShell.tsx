'use client';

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
