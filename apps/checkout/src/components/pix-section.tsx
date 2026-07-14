import { PublicCharge } from "@/lib/api";
import { StatusBadge } from "./status-badge";
import { CopyButton } from "./copy-button";

const PAYABLE_STATUSES = new Set(["PENDING", "PROCESSING"]);

export function PixSection({ charge }: { charge: PublicCharge }) {
  const isPayable = PAYABLE_STATUSES.has(charge.status);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-white p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Pix</h3>
        <StatusBadge status={charge.status} />
      </div>

      {isPayable ? (
        <div className="flex flex-col items-center gap-4">
          {charge.pixQrCode && (
            // eslint-disable-next-line @next/next/no-img-element -- imagem base64 gerada pelo gateway, não é um asset estático
            <img
              src={`data:image/png;base64,${charge.pixQrCode}`}
              alt="QR Code Pix"
              className="h-48 w-48 rounded-md border border-[var(--border)]"
            />
          )}
          {charge.pixCopyPaste && (
            <div className="w-full">
              <p className="mb-2 text-sm text-[var(--muted)]">Pix copia e cola</p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={charge.pixCopyPaste}
                  className="min-w-0 flex-1 truncate rounded-md border border-[var(--border)] bg-gray-50 px-3 py-2 text-sm"
                />
                <CopyButton value={charge.pixCopyPaste} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-[var(--muted)]">
          {charge.status === "CONFIRMED"
            ? "Pagamento via Pix confirmado."
            : "Este Pix não está mais disponível."}
        </p>
      )}
    </div>
  );
}
