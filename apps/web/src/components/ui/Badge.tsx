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
// A cor vive na BORDA e no fundo a 10%; o texto é SEMPRE preto. Confere com a
// referência visual do token set, onde as seis tags aparecem com preenchimento
// clarinho e contorno colorido.
//
// A regra escrita abre exceção de texto BRANCO no #ff0000 "para contraste", mas
// isso só faria sentido sobre vermelho sólido: no fundo a 10% (~#ffe6e6) o branco
// dá 1.19:1, o pior contraste possível de todas as combinações. A exceção não se
// aplica a este estilo — preto sobre os seis fundos dá de 17.7:1 a 19.7:1.
const variantClasses: Record<BadgeVariant, string> = {
    default: 'bg-status-gray/10 border-status-gray',
    success: 'bg-status-green/10 border-status-green',
    warning: 'bg-status-orange/10 border-status-orange',
    danger: 'bg-status-red/10 border-status-red',
    info: 'bg-status-blue/10 border-status-blue',
    purple: 'bg-status-purple/10 border-status-purple',
};

// Altura 28px (faixa do spec: 28–32px), texto Montserrat Regular 14px (faixa: 14–16px),
// raio 19px, padding lateral 20px. A altura vem de `h-7` explícito, não do padding: o
// token text-body-md carrega line-height 150% (21px, regra de "02 — Tipografia"), que
// com padding vertical daria 29px. Fixar h-7 respeita os dois tokens ao mesmo tempo.
// Não há prop `size`: existia com dois valores que geravam a mesma classe.

export function Badge({ variant = 'default', icon: Icon, title, className, children }: BadgeProps) {
    return (
        <span
            title={title}
            className={cn(
                // max-w-full + overflow-hidden: a etiqueta não pode ser mais larga que a célula
// que a contém. Sem isso, "Desconto pendente" numa coluna de 180px ia escrever por
// cima da coluna vizinha — e o mesmo acontecia com "Configurações" na Auditoria e
// "Gateway não configurado" nas Formas de Pagamento. Agora corta com reticências
// (o texto inteiro fica no title de quem passar um), em vez de invadir o vizinho.
'inline-flex h-7 max-w-full items-center gap-1 overflow-hidden text-ellipsis whitespace-nowrap rounded-lg border px-5 text-body-md text-black',
                variantClasses[variant],
                className,
            )}
        >
            {Icon && <Icon className="w-3 h-3 shrink-0" />}
            {children}
        </span>
    );
}
