'use client';

import { cn } from '@/lib/utils/cn';

export interface TabItem<T extends string = string> {
    id: T;
    label: string;
}

interface TabsProps<T extends string = string> {
    tabs: readonly TabItem<T>[];
    activeId: T;
    onChange: (id: T) => void;
    className?: string;
}

/**
 * Abas da tela de detalhes (token set "06 — Tabs de Navegação").
 *
 * O estado ativo é o fundo CINZA (#f5f5f5) e o padrão é o BRANCO (#ffffff) —
 * invertido em relação à convenção usual de destacar o item selecionado. É o que
 * o token set define, e a única pista visual de seleção: não há sublinhado, cor
 * de marca nem negrito, e o texto é preto nos dois estados.
 *
 * Existe como componente compartilhado porque a regra é "não criar novas abas nem
 * variantes fora das já definidas" — concentrar a aparência aqui é o que impede
 * a próxima tela de inventar a sua.
 */
export function Tabs<T extends string = string>({ tabs, activeId, onChange, className }: TabsProps<T>) {
    return (
        <div role="tablist" className={cn('flex border-b border-light-400', className)}>
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    role="tab"
                    aria-selected={activeId === tab.id}
                    onClick={() => onChange(tab.id)}
                    className={cn(
                        // rounded-none explícito: o reset do Tailwind não zera o raio de
                        // <button>, e o spec exige 0px (tabs retangulares).
                        'h-[66px] shrink-0 rounded-none px-6 text-body-lg text-text-primary transition-colors',
                        activeId === tab.id ? 'bg-light-200' : 'bg-white hover:bg-light-200',
                    )}
                >
                    {tab.label}
                </button>
            ))}
        </div>
    );
}
