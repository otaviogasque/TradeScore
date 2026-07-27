'use client';

import { cn } from '@/lib/utils/cn';

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple';
type BadgeSize = 'sm' | 'md';

interface BadgeProps {
    variant?: BadgeVariant;
    size?: BadgeSize;
    className?: string;
    children: React.ReactNode;
}

// Paleta fixa do design system (ver token set "04 — Tags de Status") — cores de
// status nunca devem ser alteradas, só reaproveitadas. Texto sempre preto sobre
// todas as cores, exceto o vermelho (Status/Red), que exige texto branco pro contraste.
const variantClasses: Record<BadgeVariant, string> = {
    default: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]',
    success: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]',
    warning: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]',
    danger:  'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]',
    info:    'bg-[#2979ff]/10 text-[#2979ff] border border-[#2979ff]',
    purple:  'bg-[#d500f9]/10 text-[#d500f9] border border-[#d500f9]',
};

// Texto Montserrat Regular 14-16px, radius 19px (pill parcial) e altura 28-32px.
const sizeClasses: Record<BadgeSize, string> = {
    sm: 'px-3 py-1 text-sm',
    md: 'px-3.5 py-1.5 text-base',
};

export function Badge({ variant = 'default', size = 'md', className, children }: BadgeProps) {
    return (
        <span className={cn('inline-flex items-center rounded-full font-normal', variantClasses[variant], sizeClasses[size], className)}>
            {children}
        </span>
    );
}
