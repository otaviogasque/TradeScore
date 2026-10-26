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

// Cada forma de pagamento configurada numa negociação (PIX, boleto, cartão Asaas,
// cartão Cielo) tem seu próprio link — esta página mostra sempre UMA cobrança
// específica, nunca uma lista com todas juntas.
export default function ChargeCheckoutPage() {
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

  const { charge } = data;
  // Uma cobrança de cartão via Cielo ainda não resolvida (PENDING/FAILED) é sempre
  // a que o operador já configurou de antemão — o formulário aparece no lugar do
  // redirecionamento padrão de cartão.
  const isResolvableCieloCard =
    charge.method === "CREDIT_CARD" &&
    charge.gateway === "CIELO" &&
    (charge.status === "PENDING" || charge.status === "FAILED");

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <header className="mb-8 text-center">
        <p className="text-sm text-[var(--muted)]">Pagamento de</p>
        <h1 className="text-2xl font-semibold">{data.customerName}</h1>
        <p className="mt-2 text-3xl font-bold text-[var(--primary)]">
          {formatCurrency(charge.amount, charge.currency ?? "BRL")}
        </p>
      </header>

      {charge.method === "PIX" && <PixSection charge={charge} />}
      {charge.method === "BOLETO" && <BoletoSection charge={charge} />}
      {charge.method === "CREDIT_CARD" && (
        isResolvableCieloCard ? (
          <CieloCardPaymentForm
            chargeId={charge.id}
            token={token}
            amount={charge.amount}
            installments={charge.installments}
            onPaid={load}
          />
        ) : (
          <CardSection charge={charge} />
        )
      )}

      <footer className="mt-10 text-center text-xs text-[var(--muted)]">
        Pagamento processado com segurança via TradeScore.
      </footer>
    </main>
  );
}
