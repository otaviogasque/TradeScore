"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CheckoutApiError, PublicCheckout, fetchPublicCheckout } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { PixSection } from "@/components/pix-section";
import { BoletoSection } from "@/components/boleto-section";
import { CardSection } from "@/components/card-section";
import { CieloCardPaymentForm } from "@/components/cielo-card-payment-form";

// Atualização de status só por polling — não existe endpoint público de "atualizar
// agora" (mantém a superfície pública estritamente de leitura, ver plano técnico).
const POLL_INTERVAL_MS = 10_000;

export default function SaleCheckoutPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [data, setData] = useState<PublicCheckout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = await fetchPublicCheckout(params.id, token);
      setData(result);
      setError(null);
    } catch (err) {
      setError(
        err instanceof CheckoutApiError
          ? err.message
          : "Não foi possível carregar os dados do pagamento. Tente novamente em instantes.",
      );
    } finally {
      setLoading(false);
    }
  }, [params.id, token]);

  useEffect(() => {
    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-[var(--muted)]">Carregando dados do pagamento...</p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-[var(--border)] bg-white p-6 text-center">
          <h1 className="mb-2 text-lg font-semibold">Não foi possível abrir este link</h1>
          <p className="text-sm text-[var(--muted)]">
            {error ?? "Verifique se o link está correto ou entre em contato com quem enviou este link."}
          </p>
        </div>
      </main>
    );
  }

  const charges = data.payments.flatMap((payment) => payment.charges);
  // Já quitado se qualquer cobrança já confirmada — nesse caso não faz sentido
  // continuar oferecendo o autoatendimento de cartão via Cielo.
  const alreadyPaid = charges.some((charge) => charge.status === "CONFIRMED");

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <header className="mb-8 text-center">
        <p className="text-sm text-[var(--muted)]">Pagamento de</p>
        <h1 className="text-2xl font-semibold">{data.customerName}</h1>
        <p className="mt-2 text-3xl font-bold text-[var(--primary)]">
          {formatCurrency(data.totalAmount)}
        </p>
      </header>

      {charges.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-white p-6 text-center text-sm text-[var(--muted)]">
          Nenhuma forma de pagamento foi configurada para esta negociação ainda.
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {charges.map((charge) => {
            if (charge.method === "PIX") return <PixSection key={charge.id} charge={charge} />;
            if (charge.method === "BOLETO") return <BoletoSection key={charge.id} charge={charge} />;
            if (charge.method === "CREDIT_CARD") return <CardSection key={charge.id} charge={charge} />;
            return null;
          })}
        </div>
      )}

      {!alreadyPaid && (
        <div className="mt-6">
          <CieloCardPaymentForm
            negotiationId={data.negotiationId}
            token={token}
            amount={data.totalAmount}
            onPaid={load}
          />
        </div>
      )}

      <footer className="mt-10 text-center text-xs text-[var(--muted)]">
        Pagamento processado com segurança via TradeScore.
      </footer>
    </main>
  );
}
