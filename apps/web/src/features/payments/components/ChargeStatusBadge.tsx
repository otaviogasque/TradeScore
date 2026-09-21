'use client';

import { Clock, CheckCircle, XCircle, RotateCcw, LucideIcon } from 'lucide-react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { ChargeStatus } from '../types/charge.types';

/**
 * Vocabulário e cores próprios do Charge (billing) — independentes do
 * PaymentStatus legado (payment.types.ts). REFUNDED tem badge dedicado
 * ("Estornado"): é dinheiro que já foi pago e depois devolvido, um evento
 * de negócio diferente de "cancelado" (nunca chegou a ser pago).
 */
// Só o vocabulário do Charge vive aqui. A aparência (cor, borda, raio, altura,
// cor do texto) é do <Badge> — ver token set "04 — Tags de Status".
const CHARGE_STATUS_BADGES: Record<ChargeStatus, { icon: LucideIcon; variant: BadgeVariant; label: string }> = {
    PENDING: { icon: Clock, variant: 'warning', label: 'Pendente' },
    PROCESSING: { icon: Clock, variant: 'warning', label: 'Pendente' },
    CONFIRMED: { icon: CheckCircle, variant: 'success', label: 'Pago' },
    EXPIRED: { icon: XCircle, variant: 'danger', label: 'Expirado' },
    CANCELLED: { icon: XCircle, variant: 'default', label: 'Cancelado' },
    // FAILED tem rótulo próprio pelo mesmo motivo que REFUNDED: é outro evento
    // de negócio. "Cancelado" era o rótulo dos dois, e a diferença decide a
    // ação de quem cobra — recusado pede outra tentativa (outro cartão, outra
    // forma), cancelado pede que não se insista. Em `danger` e não `default`
    // porque uma recusa de pagamento não é estado neutro.
    FAILED: { icon: XCircle, variant: 'danger', label: 'Recusado' },
    REFUNDED: { icon: RotateCcw, variant: 'purple', label: 'Estornado' },
};

export function ChargeStatusBadge({ status }: { status: ChargeStatus }) {
    const badge = CHARGE_STATUS_BADGES[status];
    return (
        <Badge variant={badge.variant} icon={badge.icon}>
            {badge.label}
        </Badge>
    );
}
