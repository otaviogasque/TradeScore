'use client';

import { Clock, CheckCircle, XCircle, RotateCcw } from 'lucide-react';
import { ChargeStatus } from '../types/charge.types';

/**
 * Vocabulário e cores próprios do Charge (billing) — independentes do
 * PaymentStatus legado (payment.types.ts). REFUNDED tem badge dedicado
 * ("Estornado"): é dinheiro que já foi pago e depois devolvido, um evento
 * de negócio diferente de "cancelado" (nunca chegou a ser pago).
 */
// Paleta fixa do design system (ver token set "04 — Tags de Status") — texto
// preto sobre todas as cores, exceto vermelho (Status/Red), que exige branco.
const CHARGE_STATUS_BADGES: Record<ChargeStatus, { icon: typeof Clock; className: string; label: string }> = {
    PENDING: { icon: Clock, className: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]', label: 'Pendente' },
    PROCESSING: { icon: Clock, className: 'bg-[#ff9100]/10 text-[#ff9100] border border-[#ff9100]', label: 'Pendente' },
    CONFIRMED: { icon: CheckCircle, className: 'bg-[#00e676]/10 text-[#00e676] border border-[#00e676]', label: 'Pago' },
    EXPIRED: { icon: XCircle, className: 'bg-[#ff0000]/10 text-[#ff0000] border border-[#ff0000]', label: 'Expirado' },
    CANCELLED: { icon: XCircle, className: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]', label: 'Cancelado' },
    FAILED: { icon: XCircle, className: 'bg-[#b2b2b2]/10 text-[#b2b2b2] border border-[#b2b2b2]', label: 'Cancelado' },
    REFUNDED: { icon: RotateCcw, className: 'bg-[#d500f9]/10 text-[#d500f9] border border-[#d500f9]', label: 'Estornado' },
};

export function ChargeStatusBadge({ status }: { status: ChargeStatus }) {
    const badge = CHARGE_STATUS_BADGES[status];
    const Icon = badge.icon;
    return (
        <span className={`inline-flex items-center gap-1 whitespace-nowrap px-3 py-1 rounded-full text-sm font-normal ${badge.className}`}>
            <Icon className="w-3 h-3" />
            {badge.label}
        </span>
    );
}
