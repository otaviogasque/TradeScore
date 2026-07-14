export type ChargeMethod = "PIX" | "BOLETO" | "CREDIT_CARD" | "DEBIT_CARD";

export type ChargeStatus =
  | "PENDING"
  | "PROCESSING"
  | "CONFIRMED"
  | "FAILED"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED";

export interface PublicCharge {
  id: string;
  method: ChargeMethod;
  status: ChargeStatus;
  amount: string;
  dueDate: string;
  pixCopyPaste: string | null;
  pixQrCode: string | null;
  boletoUrl: string | null;
  checkoutUrl: string | null;
}

export interface PublicPayment {
  id: string;
  status: string;
  totalAmount: string;
  currency: string;
  charges: PublicCharge[];
}

export interface PublicCheckout {
  negotiationId: string;
  customerName: string;
  status: string;
  totalAmount: string;
  payments: PublicPayment[];
}

export class CheckoutApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Sem cookies/sessão — a única credencial é o token assinado que vem na própria URL
// compartilhada pelo operador (ver plano técnico do checkout público).
export async function fetchPublicCheckout(
  negotiationId: string,
  token: string,
): Promise<PublicCheckout> {
  const res = await fetch(
    `/api/public/checkout/${negotiationId}?token=${encodeURIComponent(token)}`,
    { cache: "no-store" },
  );

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new CheckoutApiError(
      res.status,
      body?.message ?? "Não foi possível carregar os dados do pagamento.",
    );
  }

  return res.json();
}
