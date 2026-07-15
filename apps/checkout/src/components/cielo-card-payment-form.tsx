"use client";

import { useState } from "react";
import { CIELO_CARD_BRANDS, CheckoutApiError, CieloCardBrand, submitCieloCardPayment } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

interface CieloCardPaymentFormProps {
  negotiationId: string;
  token: string;
  amount: string;
  onPaid: () => void;
}

// O cliente digita o cartão aqui e ele vai direto para a Cielo — o TradeScore nunca
// armazena esses dados (ver plano de arquitetura do checkout público). Só aparece no
// lugar de uma cobrança de cartão via Cielo que o operador já configurou de antemão
// (mesmo modelo do cartão Asaas) — o valor é sempre o dessa cobrança específica,
// nunca escolhido pelo cliente.
export function CieloCardPaymentForm({ negotiationId, token, amount, onPaid }: CieloCardPaymentFormProps) {
  const [number, setNumber] = useState("");
  const [holder, setHolder] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [brand, setBrand] = useState<CieloCardBrand>("Visa");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setDeclined(false);

    try {
      const result = await submitCieloCardPayment(negotiationId, token, {
        number: number.replace(/\s/g, ""),
        holder,
        expirationDate,
        securityCode,
        brand,
      });

      if (result.status === "CONFIRMED") {
        onPaid();
      } else {
        setDeclined(true);
      }
    } catch (err) {
      setError(
        err instanceof CheckoutApiError
          ? err.message
          : "Não foi possível processar o pagamento com cartão. Tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-white p-6">
      <h3 className="mb-1 text-lg font-semibold">Pagar com cartão de crédito</h3>
      <p className="mb-4 text-sm text-[var(--muted)]">
        Valor a ser cobrado: <strong>{formatCurrency(amount)}</strong>, em 1x.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          required
          placeholder="Número do cartão"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Nome impresso no cartão"
          value={holder}
          onChange={(e) => setHolder(e.target.value)}
          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-3 gap-3">
          <input
            required
            placeholder="MM/AAAA"
            value={expirationDate}
            onChange={(e) => setExpirationDate(e.target.value)}
            className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="CVV"
            value={securityCode}
            onChange={(e) => setSecurityCode(e.target.value)}
            className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          />
          <select
            value={brand}
            onChange={(e) => setBrand(e.target.value as CieloCardBrand)}
            className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          >
            {CIELO_CARD_BRANDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        {declined && (
          <p className="text-sm text-red-600">
            Pagamento recusado. Verifique os dados do cartão e tente novamente.
          </p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-1 rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
        >
          {submitting ? "Processando..." : "Pagar"}
        </button>
      </form>
    </div>
  );
}
