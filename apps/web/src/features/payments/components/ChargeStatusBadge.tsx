'use client';

import { Clock, CheckCircle, XCircle, RotateCcw } from 'lucide-react';
import { ChargeStatus } from '../types/charge.types';

/**
 * Vocabulário e cores próprios do Charge (billing) — independentes do
 * PaymentStatus legado (payment.types.ts). REFUNDED tem badge dedicado
 * ("Estornado"): é dinheiro que já foi pago e depois devolvido, um evento
 * de negócio diferente de "cancelado" (nunca chegou a ser pago).
 */
const CHARGE_STATUS_BADGES: Record<ChargeStatus, { icon: typeof Clock; className: string; label: string }> = {
    PENDING: { icon: Clock, className: 'bg-yellow-100 text-yellow-800', label: 'Pendente' },
    PROCESSING: { icon: Clock, className: 'bg-yellow-100 text-yellow-800', label: 'Pendente' },
    CONFIRMED: { icon: CheckCircle, className: 'bg-green-100 text-green-800', label: 'Pago' },
    EXPIRED: { icon: XCircle, className: 'bg-red-100 text-red-800', label: 'Expirado' },
    CANCELLED: { icon: XCircle, className: 'bg-gray-100 text-gray-700', label: 'Cancelado' },
    FAILED: { icon: XCircle, className: 'bg-gray-100 text-gray-700', label: 'Cancelado' },
    REFUNDED: { icon: RotateCcw, className: 'bg-purple-100 text-purple-700', label: 'Estornado' },
};

export function ChargeStatusBadge({ status }: { status: ChargeStatus }) {
    const badge = CHARGE_STATUS_BADGES[status];
    const Icon = badge.icon;
    return (
        <span className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-1 rounded-full text-xs ${badge.className}`}>
            <Icon className="w-3 h-3" />
            {badge.label}
        </span>
    );
}
