import { Injectable } from '@nestjs/common';
import { ChargeStatus, Prisma } from '@prisma/client';
import { CieloHttpClient } from '../../../infra/cielo/cielo-http.client';
import { mapCieloStatusToChargeStatus } from '../domain/cielo-status-mapping';
import { sanitizeForLog } from '../../../shared/utils/sanitize-for-log';

// Classe independente, deliberadamente FORA da interface PaymentGatewayAdapter — a
// Cielo (no modelo usado hoje) recebe os dados do cartão diretamente na chamada de
// cobrança (transação síncrona, aprovada/negada na mesma resposta), diferente do
// modelo de "invoice hospedada" que PaymentGatewayAdapter/GatewayChargeInput foram
// desenhados para representar (só amount/customer/dueDate, sem dado de cartão).
// Forçar a Cielo nessa interface exigiria alterá-la (adicionar campos de cartão) —
// decisão explicitamente fora de escopo. Por isso a Cielo é consumida só pelo caminho
// paralelo e explícito de CreateCieloCardChargeUseCase/CieloChargesController,
// nunca através do token PAYMENT_GATEWAY_ADAPTER (que continua apontando só para a
// AsaasAdapter, exatamente como antes).

export type CieloCardBrand =
  | 'Visa'
  | 'Master'
  | 'Amex'
  | 'Elo'
  | 'Aura'
  | 'JCB'
  | 'Diners'
  | 'Discover'
  | 'Hipercard';

export interface CieloCardChargeInput {
  customer: {
    name: string;
    email: string | null;
  };
  amount: number;
  externalReference: string;
  description?: string;
  installments?: number;
  card: {
    number: string;
    holder: string;
    expirationDate: string;
    securityCode: string;
    brand: CieloCardBrand;
  };
  // Pede pra Cielo tokenizar o cartão (retorna CreditCard.CardToken na resposta) —
  // usado só no 1º ciclo de uma cobrança recorrente, pra permitir recobrar os
  // ciclos seguintes sem o cliente preencher o cartão de novo (ver
  // createTokenizedCardCharge). Nunca usado no parcelado normal.
  saveCard?: boolean;
}

export interface CieloTokenizedCardChargeInput {
  customer: {
    name: string;
    email: string | null;
  };
  amount: number;
  externalReference: string;
  description?: string;
  cardToken: string;
}

export interface CieloCardChargeResult {
  externalChargeId: string;
  status: ChargeStatus;
  raw: unknown;
  // Só vem preenchido quando a chamada pediu saveCard=true e a Cielo tokenizou o
  // cartão com sucesso.
  cardToken?: string;
}

interface CieloSaleResponse {
  payment: {
    paymentId: string;
    status: number;
    returnMessage?: string;
    creditCard?: {
      cardToken?: string;
    };
  };
}

const SOFT_DESCRIPTOR_MAX_LENGTH = 13;

@Injectable()
export class CieloAdapter {
  constructor(private readonly http: CieloHttpClient) {}

  async createCardCharge(input: CieloCardChargeInput): Promise<CieloCardChargeResult> {
    // A Cielo exige o valor em centavos (inteiro), diferente do resto do domínio
    // (que usa reais/decimal, ex.: Charge.amount) — conversão interna, não vaza
    // para quem chama este adapter.
    const amountInCents = Math.round(input.amount * 100);

    const response = await this.http.request<CieloSaleResponse>('POST', '/1/sales/', {
      MerchantOrderId: input.externalReference,
      Customer: {
        Name: input.customer.name,
        Email: input.customer.email ?? undefined,
      },
      Payment: {
        Type: 'CreditCard',
        Amount: amountInCents,
        Installments: input.installments ?? 1,
        Capture: true,
        SoftDescriptor: input.description?.slice(0, SOFT_DESCRIPTOR_MAX_LENGTH),
        CreditCard: {
          CardNumber: input.card.number,
          Holder: input.card.holder,
          ExpirationDate: input.card.expirationDate,
          SecurityCode: input.card.securityCode,
          Brand: input.card.brand,
          SaveCard: input.saveCard || undefined,
        },
      },
    });

    return {
      externalChargeId: response.payment.paymentId,
      status: mapCieloStatusToChargeStatus(response.payment.status),
      // Sanitiza antes de persistir: a Cielo já mascara o PAN por padrão na resposta,
      // mas isso não é uma garantia contratual — não custa nada remover como defesa
      // extra antes de gravar o payload inteiro no banco.
      raw: sanitizeForLog(response) as Prisma.InputJsonValue,
      cardToken: response.payment.creditCard?.cardToken,
    };
  }

  // Recarga de um ciclo recorrente (2º em diante) — usa o CardToken tokenizado no
  // 1º ciclo (createCardCharge com saveCard=true) em vez dos dados crus do cartão,
  // que o TradeScore nunca guarda. Sempre 1x: o parcelamento é decidido só no 1º
  // ciclo, os demais são cobranças avulsas de uma parcela cada.
  async createTokenizedCardCharge(input: CieloTokenizedCardChargeInput): Promise<CieloCardChargeResult> {
    const amountInCents = Math.round(input.amount * 100);

    const response = await this.http.request<CieloSaleResponse>('POST', '/1/sales/', {
      MerchantOrderId: input.externalReference,
      Customer: {
        Name: input.customer.name,
        Email: input.customer.email ?? undefined,
      },
      Payment: {
        Type: 'CreditCard',
        Amount: amountInCents,
        Installments: 1,
        Capture: true,
        SoftDescriptor: input.description?.slice(0, SOFT_DESCRIPTOR_MAX_LENGTH),
        CreditCard: {
          CardToken: input.cardToken,
        },
      },
    });

    return {
      externalChargeId: response.payment.paymentId,
      status: mapCieloStatusToChargeStatus(response.payment.status),
      // Sanitiza antes de persistir: a Cielo já mascara o PAN por padrão na resposta,
      // mas isso não é uma garantia contratual — não custa nada remover como defesa
      // extra antes de gravar o payload inteiro no banco.
      raw: sanitizeForLog(response) as Prisma.InputJsonValue,
    };
  }

  async cancelCharge(externalChargeId: string): Promise<void> {
    await this.http.request('PUT', `/1/sales/${externalChargeId}/void`);
  }
}
