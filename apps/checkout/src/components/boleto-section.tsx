import { PublicCharge } from "@/lib/api";
import { StatusBadge } from "./status-badge";
import { formatDate } from "@/lib/format";

const PAYABLE_STATUSES = new Set(["PENDING", "PROCESSING"]);

export function BoletoSection({ charge }: { charge: PublicCharge }) {
  const isPayable = PAYABLE_STATUSES.has(charge.status) && Boolean(charge.boletoUrl);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-white p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Boleto</h3>
        <StatusBadge status={charge.status} />
      </div>

      {isPayable ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-[var(--muted)]">Vencimento: {formatDate(charge.dueDate)}</p>
          <a
            href={charge.boletoUrl!}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded-md bg-[var(--primary)] px-4 py-2 text-center text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
          >
            Visualizar boleto
          </a>
        </div>
      ) : (
        <p className="text-sm text-[var(--muted)]">
          {charge.status === "CONFIRMED"
            ? "Pagamento via boleto confirmado."
            : "Este boleto não está mais disponível."}
        </p>
      )}
    </div>
  );
}
