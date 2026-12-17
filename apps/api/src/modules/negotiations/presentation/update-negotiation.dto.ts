import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * O que a edição genérica (PUT /negotiations/:id) ainda pode mudar: só o que não
 * mexe em dinheiro nem no andamento da negociação.
 *
 * Até 02/10/2026 este DTO aceitava `status` como texto livre e todos os valores
 * (`proposedAmount`, `amountRecovered`, `remainingBalance`...), sem regra nenhuma.
 * Um PUT concluía a negociação sem pagamento, marcava "acordado" e disparava a
 * comissão, ou trocava o valor depois de o desconto ter sido aprovado (VULN-007).
 * Nenhuma tela usava esses campos.
 *
 * Status e valores mudam só pelos caminhos que têm a regra:
 *   acordado        ← primeiro pagamento que não quita (registerRecoveryTx)
 *   concluído       ← pagamento confirmado (registerRecoveryTx) ou aprovação
 *                     manual com comprovante validado (POST :id/manual-approval)
 *   cancelado       ← PUT :id/close
 *   em andamento    ← estorno que reabre o saldo (reverseRecoveryTx)
 *
 * Com `forbidNonWhitelisted` no ValidationPipe, mandar qualquer campo que não
 * esteja aqui é 400 explícito, não descarte silencioso.
 */
export class UpdateNegotiationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  plannedInstallments?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
