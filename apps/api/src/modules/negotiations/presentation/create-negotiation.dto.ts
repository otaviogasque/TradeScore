import { ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { OBSERVACAO_MAX, OBSERVACAO_MAX_MESSAGE, TrimObservacao } from '../../../shared/utils/observacao';

export class CreateNegotiationDto {
  @IsUUID()
  customerId: string;

  // Toda negociação nasce `pendente` — o servidor grava PENDING sem ler este
  // campo. Até 02/10/2026 ele aceitava os cinco status, e `concluido` na criação
  // encerrava a dívida sem cobrança nem pagamento (VULN-007). O campo continua
  // existindo só para o front antigo, que manda `pendente`, não levar 400 durante
  // o deploy: com forbidNonWhitelisted, remover a propriedade quebraria a criação.
  // Qualquer outro valor é recusado.
  @IsOptional()
  @IsString()
  @IsIn(['pendente'], { message: 'Negociação sempre começa como pendente; o status muda pelo pagamento, pela aprovação manual ou pelo encerramento' })
  status?: string;

  // Parcelas (Installment) que esta negociação está cobrindo — originalAmount é
  // calculado no backend a partir delas, não recebido do cliente.
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  installmentIds: string[];

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  proposedAmount: number;

  // discountAmount e discountPercent: aceitos só para o front atual não levar
  // 400 (forbidNonWhitelisted), e IGNORADOS — o servidor calcula os dois a
  // partir das parcelas e do valor proposto (VULN-006).
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  plannedInstallments?: number;

  // Observação do operador ao registrar a negociação (abatimento, combinado
  // específico...). Vira a primeira anotação do histórico, com autor e data —
  // ver NegotiationsRepository.createWithInstallments. Só espaços = sem observação.
  @IsOptional()
  @IsString()
  @TrimObservacao()
  @MaxLength(OBSERVACAO_MAX, { message: OBSERVACAO_MAX_MESSAGE })
  notes?: string;

  // Campanha com condição especial de desconto (ver CreateNegotiationsUseCase) —
  // quando informada, seu maxDiscountPercent substitui o teto global de
  // Settings na decisão de aprovação automática de desconto.
  @IsOptional()
  @IsUUID()
  campaignId?: string;
}
