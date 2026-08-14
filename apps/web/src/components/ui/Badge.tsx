'use client';

import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

interface BadgeProps {
    variant?: BadgeVariant;
    /** Ícone opcional à esquerda do texto, renderizado em 12px. */
    icon?: LucideIcon;
    /** Tooltip nativo (atributo title do span). */
    title?: string;
    className?: string;
    children: React.ReactNode;
}

// Componente fixo de negócio (token set "04 — Tags de Status"): cor, texto e raio
// não podem ser alterados.
//
// O preenchimento é SÓLIDO, não uma tinta a 10% como era antes. É o que a regra
// da exceção denuncia: se o fundo fosse 10%, o preto seria legível em todas as
// seis e não haveria por que abrir exceção de texto branco no vermelho.
//
// Texto preto sobre as seis cores sólidas: de 4.8:1 (roxo) a 19.7:1 (cinza).
// A exceção do #ff0000 é a única combinação do design system que fica abaixo de
// AA para texto normal — branco sobre vermelho dá 4.0:1 (o preto daria 5.3:1).
// Mantida porque a regra é explícita e o componente é fechado.
const variantClasses: Record<BadgeVariant, string> = {
    default: 'bg-status-gray text-black',
    success: 'bg-status-green text-black',
    warning: 'bg-status-orange text-black',
    danger: 'bg-status-red text-white',
    info: 'bg-status-blue text-black',
    purple: 'bg-status-purple text-black',
};

// Altura 28px (faixa do spec: 28–32px), texto Montserrat Regular 14px (faixa: 14–16px),
// raio 19px, padding lateral 20px. A altura vem de `h-7` explícito, não do padding: o
// token text-body-md carrega line-height 150% (21px, regra de "02 — Tipografia"), que
// com padding vertical daria 29px. Fixar h-7 respeita os dois tokens ao mesmo tempo.
// Sem borda: com preenchimento sólido ela seria da mesma cor do fundo, invisível.
// Não há prop `size`: existia com dois valores que geravam a mesma classe.

export function Badge({ variant = 'default', icon: Icon, title, className, children }: BadgeProps) {
    return (
        <span
            title={title}
            className={cn(
                'inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg px-5 text-body-md',
                variantClasses[variant],
                className,
            )}
        >
            {Icon && <Icon className="w-3 h-3 shrink-0" />}
            {children}
        </span>
    );
}
