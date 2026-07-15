export type ChargeMethod = "PIX" | "BOLETO" | "CREDIT_CARD" | "DEBIT_CARD";

export type ChargeStatus =
  | "PENDING"
  | "PROCESSING"
  | "CONFIRMED"
  | "FAILED"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED";

export type ChargeGateway = "ASAAS" | "MERCADO_PAGO" | "MANUAL" | "CIELO";

export interface PublicCharge {
  id: string;
  method: ChargeMethod;
  // Não é sensível — só diz qual UI renderizar (cartão via Cielo é um formulário
  // inline; via Asaas é um redirecionamento para a página hospedada por ela).
  gateway: ChargeGateway;
  status: ChargeStatus;
  amount: string;
  dueDate: string;
  pixCopyPaste: string | null;
  pixQrCode: string | null;
  boletoUrl: string | null;
  checkoutUrl: string | null;
  // Só relevante para cartão via Cielo — parcelas definidas pelo operador ao
  // configurar a cobrança (o cliente final nunca escolhe isso aqui).
  installments: number;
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

export const CIELO_CARD_BRANDS = [
  "Visa", "Master", "Amex", "Elo", "Aura", "JCB", "Diners", "Discover", "Hipercard",
] as const;

export type CieloCardBrand = (typeof CIELO_CARD_BRANDS)[number];

export interface CieloCardData {
  number: string;
  holder: string;
  expirationDate: string;
  securityCode: string;
  brand: CieloCardBrand;
}

export interface CieloCardChargeResult {
  id: string;
  method: ChargeMethod;
  status: ChargeStatus;
  amount: string;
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

// Autoatendimento: o cliente digita o cartão aqui, que vai direto para a Cielo — o
// valor cobrado é sempre o saldo já registrado na negociação (nunca escolhido aqui),
// e a cobrança é sempre à vista (1x). Mesma credencial de acesso do fetchPublicCheckout
// (token assinado da URL), sem sessão/cookie.
export async function submitCieloCardPayment(
  negotiationId: string,
  token: string,
  card: CieloCardData,
): Promise<CieloCardChargeResult> {
  const res = await fetch(
    `/api/public/checkout/${negotiationId}/cielo/card?token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ card }),
    },
  );

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    throw new CheckoutApiError(
      res.status,
      body?.message ?? "Não foi possível processar o pagamento com cartão.",
    );
  }

  return body;
}
