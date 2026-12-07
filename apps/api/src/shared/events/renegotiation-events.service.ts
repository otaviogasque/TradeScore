import { Injectable, Logger } from '@nestjs/common';

type Listener = (id: string) => Promise<unknown>;

/**
 * Avisa o billing quando algo pode liberar os boletos futuros de uma
 * renegociação:
 *
 *   - termo de renegociação marcado OK          (id = negociação)
 *   - cobrança confirmada (pode ser a da entrada) (id = cobrança)
 *   - comprovante da negociação validado         (id = negociação)
 *
 * Mora no SharedModule (global) para não criar dependência circular: o
 * BillingModule importa NegotiationsModule e ReceiptsModule, e o
 * ChargesRepository (quem confirma pagamento) é dependência do próprio serviço
 * que gera os boletos. Todos dependem só desta classe; o billing assina no
 * onModuleInit (ReleaseDeferredBoletosService).
 *
 * emit* nunca rejeita: falha na geração dos boletos nunca desfaz a marcação do
 * termo, a confirmação do pagamento nem a validação do comprovante. Fica no log,
 * e o botão "Gerar boletos futuros" da tela de cobranças refaz a tentativa.
 *
 * Quem está numa requisição da tela (termo OK, comprovante validado) espera a
 * promessa: a resposta volta com os boletos já gerados e a tela recarrega
 * certo. A confirmação de pagamento (webhook) não espera.
 */
@Injectable()
export class RenegotiationEventsService {
  private readonly logger = new Logger(RenegotiationEventsService.name);
  private readonly termConfirmed: Listener[] = [];
  private readonly chargeConfirmed: Listener[] = [];
  private readonly receiptValidated: Listener[] = [];
  private readonly settledManually: Listener[] = [];
  private readonly downPaymentSettledManually: Listener[] = [];

  onTermConfirmed(listener: Listener): void {
    this.termConfirmed.push(listener);
  }

  onChargeConfirmed(listener: Listener): void {
    this.chargeConfirmed.push(listener);
  }

  onReceiptValidated(listener: Listener): void {
    this.receiptValidated.push(listener);
  }

  /**
   * Negociação concluída por aprovação manual (comprovante validado): o billing
   * cancela as cobranças que ficaram em aberto — ver
   * CancelOpenChargesOnSettlementService. Decisão de 28/11/2026.
   */
  onSettledManually(listener: Listener): void {
    this.settledManually.push(listener);
  }

  emitSettledManually(negotiationId: string): Promise<void> {
    return this.emit(this.settledManually, negotiationId, 'negociação aprovada manualmente');
  }

  /**
   * Entrada de uma renegociação parcelada aprovada manualmente (07/12/2026): o
   * billing cancela só as cobranças da ENTRADA que ficaram em aberto. As
   * parcelas futuras continuam valendo.
   */
  onDownPaymentSettledManually(listener: Listener): void {
    this.downPaymentSettledManually.push(listener);
  }

  emitDownPaymentSettledManually(negotiationId: string): Promise<void> {
    return this.emit(this.downPaymentSettledManually, negotiationId, 'entrada aprovada manualmente');
  }

  emitTermConfirmed(negotiationId: string): Promise<void> {
    return this.emit(this.termConfirmed, negotiationId, 'termo OK');
  }

  emitChargeConfirmed(chargeId: string): Promise<void> {
    return this.emit(this.chargeConfirmed, chargeId, 'cobrança confirmada');
  }

  emitReceiptValidated(negotiationId: string): Promise<void> {
    return this.emit(this.receiptValidated, negotiationId, 'comprovante validado');
  }

  private async emit(listeners: Listener[], id: string, origem: string): Promise<void> {
    await Promise.all(
      listeners.map((listener) =>
        Promise.resolve()
          .then(() => listener(id))
          .catch((err: unknown) => {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.error(`Falha no efeito automático (${origem}, ${id}): ${message}`);
          }),
      ),
    );
  }
}
