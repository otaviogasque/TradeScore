import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { ChargeMethod, PaymentGateway } from '@prisma/client';

const SUPPORTED_PAYPAL_CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP'] as const;

export class NegotiationChargePlanItemDto {
  @IsEnum(ChargeMethod)
  method: ChargeMethod;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  totalValue: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  installments: number = 1;

  @IsISO8601()
  firstDueDate: string;

  // Opcional — ausente/omitido preserva o comportamento já existente (Asaas via
  // PAYMENT_GATEWAY_ADAPTER). method=CREDIT_CARD + gateway=CIELO/PAYPAL tem um
  // caminho próprio (ver GenerateNegotiationChargesUseCase); gateway=MANUAL (forma
  // de pagamento "manual" no catálogo, qualquer method) cria a Charge sem chamar
  // nenhum gateway externo — confirmação depende de comprovante validado.
  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;

  // Só relevante quando method=CREDIT_CARD + gateway=CIELO — ver comentário no
  // GenerateNegotiationChargesUseCase (parcelado vs. recorrente via token).
  @IsOptional()
  @IsBoolean()
  recurring?: boolean;

  // Só relevante quando method=CREDIT_CARD + gateway=CIELO + recurring=true — decide
  // entre recorrente automático (ausente/false — cartão tokenizado no 1º ciclo,
  // cobrado sozinho pelo scheduler) e recorrente manual (true — mesmas N cobranças
  // mensais, mas sem link/tokenização; cada ciclo exige comprovante validado e
  // confirmação manual do operador, como o gateway=MANUAL — ver
  // ConfirmManualChargeUseCase). Ignorado nas demais combinações.
  @IsOptional()
  @IsBoolean()
  manual?: boolean;

  // Só relevante quando method=CREDIT_CARD + gateway=PAYPAL — ausente/omitido
  // preserva o comportamento atual (BRL). Ignorado por qualquer outra combinação.
  @IsOptional()
  @IsIn(SUPPORTED_PAYPAL_CURRENCIES)
  currency?: (typeof SUPPORTED_PAYPAL_CURRENCIES)[number];
}

export class GenerateNegotiationChargesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NegotiationChargePlanItemDto)
  items: NegotiationChargePlanItemDto[];
}
