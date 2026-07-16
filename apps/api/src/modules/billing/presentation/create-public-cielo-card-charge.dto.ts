import { Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';
import { CieloCardDataDto } from './create-cielo-card-charge.dto';

// Sem negotiationId/amount/installments no corpo — vêm da URL (já autenticada pelo
// token do link) e do saldo da própria negociação, nunca escolhidos pelo cliente
// final (ver regra de domínio: "cliente não escolhe valor/parcelamento").
export class CreatePublicCieloCardChargeDto {
  @ValidateNested()
  @Type(() => CieloCardDataDto)
  card: CieloCardDataDto;
}
