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

// Paleta fixa do design system (ver token set "04 — Tags de Status") — cores de
// status nunca devem ser alteradas, só reaproveitadas.
//
// A cor vive na BORDA e no fundo a 10%; o texto é SEMPRE preto, sem exceção.
// Não há caso de texto branco: sobre o fundo vermelho a 10% (~#ffe6e6) o branco
// dá 1.19:1, o pior contraste de todas as combinações possíveis.
// Texto preto sobre os seis fundos: 17.7:1 a 19.7:1.
const variantClasses: Record<BadgeVariant, string> = {
    default: 'bg-status-neutral/10 border-status-neutral',
    success: 'bg-status-success/10 border-status-success',
    warning: 'bg-status-warning/10 border-status-warning',
    danger: 'bg-status-danger/10 border-status-danger',
    info: 'bg-status-info/10 border-status-info',
    purple: 'bg-status-purple/10 border-status-purple',
};

// O design system tem UM tamanho de tag: altura 28px, texto Montserrat Regular 14px,
// padding lateral 20px. `px-5 py-1 text-sm` entrega exatamente isso (14px de texto,
// line-height 20px, + 4px×2 de padding vertical = 28px).
// Não há prop `size`: existia com dois valores que geravam a mesma classe.

export function Badge({ variant = 'default', icon: Icon, title, className, children }: BadgeProps) {
    return (
        <span
            title={title}
            className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-5 py-1 text-sm font-normal text-black',
                variantClasses[variant],
                className,
            )}
        >
            {Icon && <Icon className="w-3 h-3 shrink-0" />}
            {children}
        </span>
    );
}
