import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, Max, Min } from 'class-validator';

const ADVANCE_METHODS = ['PIX', 'BOLETO'] as const;

export class CreateNegotiationAdvanceDto {
  // Quantas das últimas parcelas pendentes adiantar. O teto real (quantas existem)
  // é conferido no NegotiationAdvanceService; 60 é o máximo de parcelas de uma negociação.
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  installments: number;

  @IsIn(ADVANCE_METHODS)
  method: (typeof ADVANCE_METHODS)[number];

  @IsISO8601()
  dueDate: string;
}
