"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CheckoutApiError, PublicCheckout, fetchPublicCheckout } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

// Página de retorno do PayPal (Subscriptions, parcelado) — diferente da order à
// vista, aqui não existe captura nenhuma pra fazer: o cliente aprovou a assinatura
// UMA vez, e o PayPal cobra sozinho todo mês, por conta própria (ver
// HandlePaypalWebhookUseCase). Esta página só confirma que a aprovação aconteceu e
// explica o que vem a seguir — nenhuma chamada de captura é necessária.
export default function PaypalSubscriptionReturnPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const ourToken = searchParams.get("t") ?? "";

  const [data, setData] = useState<PublicCheckout | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPublicCheckout(params.id, ourToken)
      .then(setData)
      .catch((err) => {
        setError(
          err instanceof CheckoutApiError
            ? err.message
            : "Não foi possível carregar os dados da assinatura.",
        );
      });
  }, [params.id, ourToken]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-lg border border-[var(--border)] bg-white p-6 text-center">
        <h1 className="mb-2 text-lg font-semibold">Assinatura aprovada!</h1>
        {data ? (
          <p className="mb-4 text-sm text-[var(--muted)]">
            A partir de agora, o PayPal vai cobrar automaticamente{" "}
            <strong>{formatCurrency(data.charge.amount, data.charge.currency ?? "BRL")}</strong> todo mês, por{" "}
            {data.charge.installments}x — sem precisar de nenhuma ação sua nos próximos meses.
          </p>
        ) : error ? (
          <p className="mb-4 text-sm text-[var(--muted)]">{error}</p>
        ) : (
          <p className="mb-4 text-sm text-[var(--muted)]">Carregando os detalhes...</p>
        )}
        <a
          href={`/charge/${params.id}?token=${encodeURIComponent(ourToken)}`}
          className="inline-block rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
        >
          Ver detalhes do pagamento
        </a>
      </div>
    </main>
  );
}
