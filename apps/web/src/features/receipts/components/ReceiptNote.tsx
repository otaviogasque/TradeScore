'use client';

import { MessageSquare } from 'lucide-react';

/**
 * Observação de quem enviou o comprovante (abatimento, pagamento parcial...),
 * mostrada a quem valida. Não renderiza nada quando não há observação.
 */
export function ReceiptNote({ notes, className = '' }: { notes?: string | null; className?: string }) {
    if (!notes) return null;
    return (
        <p className={`flex gap-1.5 text-caption text-text-secondary ${className}`}>
            <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="whitespace-pre-wrap break-words">
                <span className="sr-only">Observação: </span>
                {notes}
            </span>
        </p>
    );
}
