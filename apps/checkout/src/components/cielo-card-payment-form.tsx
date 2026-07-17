"use client";

import { useState } from "react";
import { CIELO_CARD_BRANDS, CheckoutApiError, CieloCardBrand, submitCieloCardPayment } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { isValidCardNumber, isValidExpirationDate, isValidSecurityCode } from "@/lib/card-validation";

interface CieloCardPaymentFormProps {
  chargeId: string;
  token: string;
  amount: string;
  // Definido pelo operador ao configurar a cobrança — o cliente final só vê,
  // nunca escolhe (mesmo modelo do cartão Asaas).
  installments: number;
  onPaid: () => void;
}

// Digita livre, formata pra MM/AAAA (a Cielo rejeita ano com 2 dígitos, ex.: "12/26",
// mesmo sendo o formato mais comum digitado por costume — Code 126 "Expiration Date is
// invalid" sem detalhar o motivo).
function formatExpirationInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

// Rede de segurança: se por algum motivo o ano ainda estiver com 2 dígitos ao
// submeter, expande pra 4 antes de mandar pra Cielo.
function normalizeExpirationDate(value: string): string {
  const [month, year] = value.split("/");
  if (year?.length === 2) return `${month}/20${year}`;
  return value;
}

// O cliente digita o cartão aqui e ele vai direto para a Cielo — o TradeScore nunca
// armazena esses dados (ver plano de arquitetura do checkout público). Só aparece no
// lugar de uma cobrança de cartão via Cielo que o operador já configurou de antemão
// (mesmo modelo do cartão Asaas) — o valor é sempre o dessa cobrança específica,
// nunca escolhido pelo cliente.
export function CieloCardPaymentForm({ chargeId, token, amount, installments, onPaid }: CieloCardPaymentFormProps) {
  const [number, setNumber] = useState("");
  const [holder, setHolder] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [brand, setBrand] = useState<CieloCardBrand>("Visa");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  function clearCardFields() {
    setNumber("");
    setSecurityCode("");
    setExpirationDate("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setDeclined(false);
    setFieldError(null);

    if (!isValidCardNumber(number)) {
      setFieldError("Número do cartão inválido — confira os dígitos.");
      return;
    }
    if (!isValidExpirationDate(expirationDate)) {
      setFieldError("Validade inválida ou o cartão já está vencido.");
      return;
    }
    if (!isValidSecurityCode(securityCode)) {
      setFieldError("CVV inválido — deve ter 3 ou 4 dígitos.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitCieloCardPayment(chargeId, token, {
        number: number.replace(/\s/g, ""),
        holder,
        expirationDate: normalizeExpirationDate(expirationDate),
        securityCode,
        brand,
      });

      if (result.status === "CONFIRMED") {
        onPaid();
      } else {
        setDeclined(true);
        // Recusa não é erro de digitação — os dados podem estar corretos e o
        // cliente só precisa tentar outro cartão. Ainda assim não deixamos
        // número/CVV parados na tela mais tempo que o necessário.
        clearCardFields();
      }
    } catch (err) {
      setError(
        err instanceof CheckoutApiError
          ? err.message
          : "Não foi possível processar o pagamento com cartão. Tente novamente.",
      );
      clearCardFields();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-white p-6">
      <h3 className="mb-1 text-lg font-semibold">Pagar com cartão de crédito</h3>
      <p className="mb-4 text-sm text-[var(--muted)]">
        Valor a ser cobrado: <strong>{formatCurrency(amount)}</strong>, em {installments}x.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          required
          inputMode="numeric"
          placeholder="Número do cartão"
          value={number}
          onChange={(e) => setNumber(e.target.value.replace(/[^\d\s]/g, ""))}
          maxLength={19}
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
            inputMode="numeric"
            placeholder="MM/AAAA"
            value={expirationDate}
            onChange={(e) => setExpirationDate(formatExpirationInput(e.target.value))}
            className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
          />
          <input
            required
            inputMode="numeric"
            placeholder="CVV"
            value={securityCode}
            onChange={(e) => setSecurityCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
            maxLength={4}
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

        {fieldError && <p className="text-sm text-red-600">{fieldError}</p>}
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
