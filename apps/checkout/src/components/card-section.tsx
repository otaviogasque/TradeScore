import { PublicCharge } from "@/lib/api";
import { StatusBadge } from "./status-badge";

const PAYABLE_STATUSES = new Set(["PENDING", "PROCESSING"]);

// A página de pagamento com cartão é a própria página hospedada pelo gateway
// (charge.checkoutUrl — Asaas ou, desde a migração pro Checkout Cielo, também
// Cielo). Uma tentativa anterior embutia a página da Asaas via <iframe>, mas ela
// bloqueia deliberadamente esse embutimento (X-Frame-Options/CSP — prática padrão
// de gateways de pagamento contra clickjacking), confirmado em teste real: o
// iframe fica em branco/recusa a conexão, enquanto o link direto funciona
// normalmente. Por isso o cartão é sempre um redirecionamento direto, sem tentar
// embutir.
export function CardSection({ charge }: { charge: PublicCharge }) {
  const isPayable = PAYABLE_STATUSES.has(charge.status) && Boolean(charge.checkoutUrl);
  const isPaypal = charge.gateway === "PAYPAL";

  return (
    <div className="rounded-lg border border-[var(--border)] bg-white p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Cartão de crédito</h3>
        <StatusBadge status={charge.status} />
      </div>

      {isPayable ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-[var(--muted)]">
            {isPaypal
              ? "Você será redirecionado para o PayPal para aprovar o pagamento."
              : "Você será redirecionado para a página segura de pagamento com cartão."}
          </p>
          <a
            href={charge.checkoutUrl!}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded-md bg-[var(--primary)] px-4 py-2 text-center text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
          >
            {isPaypal ? "Pagar com PayPal" : "Pagar com cartão"}
          </a>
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
