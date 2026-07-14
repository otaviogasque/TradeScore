import { PublicCharge } from "@/lib/api";
import { StatusBadge } from "./status-badge";

const PAYABLE_STATUSES = new Set(["PENDING", "PROCESSING"]);

// A página de pagamento com cartão é a própria página hospedada pela Asaas
// (charge.checkoutUrl) — embutida aqui via iframe para o cliente nunca sair
// visualmente do domínio do checkout. Navegadores não disparam onError de forma
// confiável quando um iframe é bloqueado por X-Frame-Options/CSP do lado da Asaas,
// então sempre exibimos também o link direto abaixo, em vez de depender só da
// detecção de erro do iframe.
export function CardSection({ charge }: { charge: PublicCharge }) {
  const isPayable = PAYABLE_STATUSES.has(charge.status) && Boolean(charge.checkoutUrl);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-white p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Cartão de crédito</h3>
        <StatusBadge status={charge.status} />
      </div>

      {isPayable ? (
        <div className="overflow-hidden rounded-md border border-[var(--border)]">
          <iframe
            src={charge.checkoutUrl!}
            title="Pagamento com cartão"
            className="h-[640px] w-full"
          />
          <div className="border-t border-[var(--border)] bg-gray-50 p-3 text-center text-sm">
            Prefere pagar em outra aba?{" "}
            <a
              href={charge.checkoutUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--primary)] hover:underline"
            >
              Clique aqui
            </a>
          </div>
        </div>
      ) : (
        <p className="text-sm text-[var(--muted)]">
          {charge.status === "CONFIRMED"
            ? "Pagamento com cartão confirmado."
            : "Este pagamento não está mais disponível."}
        </p>
      )}
    </div>
  );
}
