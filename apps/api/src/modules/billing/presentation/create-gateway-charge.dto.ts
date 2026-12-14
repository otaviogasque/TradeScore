import { IsIn, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';

const SUPPORTED_CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP'] as const;

export class CreateGatewayChargeDto {
  @IsUUID()
  negotiationId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsISO8601()
  dueDate: string;

  @IsOptional()
  @IsString()
  description?: string;

  // Só relevante para gateway=PAYPAL — ver PaypalOrdersAdapter/PaypalSubscriptionsAdapter.
  // Ausente preserva o comportamento atual (BRL).
  @IsOptional()
  @IsIn(SUPPORTED_CURRENCIES)
  currency?: (typeof SUPPORTED_CURRENCIES)[number];

  // Equivalente em R$ de `amount` quando currency != BRL — é o que abate da
  // negociação (ver paymentTotalBrl em domain/negotiation-advance.ts).
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amountBrl?: number;
}
