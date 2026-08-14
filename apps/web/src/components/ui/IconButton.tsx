'use client';

import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface IconButtonProps {
    icon: LucideIcon;
    /** Estado Ativo: fundo preto e ícone branco. Inativo: fundo branco e ícone preto. */
    active?: boolean;
    onClick?: () => void;
    disabled?: boolean;
    /** Vira o `title` nativo e o rótulo acessível — o botão não tem texto visível. */
    label: string;
    className?: string;
}

/**
 * Botão compacto de ícone para toolbars de filtro (token set "07 — Ícones de
 * Filtro e Atalho").
 *
 * Medidas fixas por regra: contêiner 51×51px, raio 8px, ícone de 25px centrado
 * nos dois eixos, stroke 1.5px. "Não redimensionar o contêiner" — por isso o
 * tamanho não é configurável por prop.
 *
 * Só ícones outlined: o lucide-react é outline por natureza, então não há
 * variante filled a evitar aqui.
 *
 * A regra manda usar sempre em série horizontal numa toolbar, nunca solto.
 */
export function IconButton({ icon: Icon, active = false, onClick, disabled, label, className }: IconButtonProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={label}
            aria-label={label}
            aria-pressed={active}
            className={cn(
                'flex h-[51px] w-[51px] shrink-0 items-center justify-center rounded-sm transition-colors',
                'disabled:cursor-not-allowed disabled:opacity-30',
                active ? 'bg-black text-white' : 'bg-white text-black',
                className,
            )}
        >
            <Icon className="h-[25px] w-[25px]" strokeWidth={1.5} />
        </button>
    );
}
