import { ChargeStatus } from "@/lib/api";

const STATUS_CONFIG: Record<ChargeStatus, { label: string; className: string }> = {
  PENDING: { label: "Aguardando pagamento", className: "bg-amber-100 text-amber-800" },
  PROCESSING: { label: "Processando", className: "bg-blue-100 text-blue-800" },
  CONFIRMED: { label: "Pago", className: "bg-emerald-100 text-emerald-800" },
  FAILED: { label: "Falhou", className: "bg-red-100 text-red-800" },
  EXPIRED: { label: "Expirado", className: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
  REFUNDED: { label: "Reembolsado", className: "bg-gray-100 text-gray-600" },
};

export function StatusBadge({ status }: { status: ChargeStatus | string }) {
  const config = STATUS_CONFIG[status as ChargeStatus] ?? {
    label: status,
    className: "bg-gray-100 text-gray-600",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${config.className}`}
    >
      {config.label}
    </span>
  );
}
