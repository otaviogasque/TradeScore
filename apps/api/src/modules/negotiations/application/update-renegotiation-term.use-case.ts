import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { S3StorageProvider } from '../../receipts/infra/s3-storage.provider';
import { validateReceiptFile } from '../../receipts/domain/receipt-file-rules';
import {
  InvalidOperationException,
  ResourceNotFoundException,
} from '../../../shared/exceptions/app.exceptions';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { TERM_STATUS, TermStatus } from '../domain/renegotiation-flow';
import { RenegotiationEventsService } from '../../../shared/events/renegotiation-events.service';

export interface UpdateRenegotiationTermInput {
  status?: TermStatus;
  // Data URI do termo assinado, mesmo formato e mesmas regras de arquivo do
  // comprovante (ver receipt-file-rules.ts).
  fileUrl?: string;
  fileName?: string;
}

const STATUS_SEM_TERMO = ['CANCELLED'];

/**
 * Termo de renegociação: o aluno assina fora do sistema, e aqui se guarda o PDF
 * e a marcação "OK". Marcar OK é o que (com a entrada paga) libera os boletos
 * futuros — ver RenegotiationEventsService / ReleaseDeferredBoletosService.
 *
 * Voltar para PENDING só afeta o que ainda não foi gerado: boleto já emitido
 * no gateway continua lá.
 */
@Injectable()
export class UpdateRenegotiationTermUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly s3: S3StorageProvider,
    private readonly events: RenegotiationEventsService,
  ) {}

  // userId null = confirmação automática (webhook da Clicksign).
  async execute(negotiationId: string, input: UpdateRenegotiationTermInput, userId: string | null) {
    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) throw new ResourceNotFoundException('Negociação', negotiationId);
    if (STATUS_SEM_TERMO.includes(negotiation.status)) {
      throw new InvalidOperationException('Negociação cancelada não recebe termo de renegociação');
    }
    if (!input.status && !input.fileUrl) {
      throw new InvalidOperationException('Informe o status do termo ou o arquivo assinado');
    }
    if (input.fileUrl && !input.fileName) {
      throw new InvalidOperationException('Informe o nome do arquivo do termo');
    }

    const data: Record<string, unknown> = {};

    if (input.fileUrl && input.fileName) {
      const { mimeType, buffer } = validateReceiptFile(input.fileUrl, input.fileName);
      let stored = input.fileUrl;
      // Sem S3 (dev local) guarda o data URI, igual aos comprovantes.
      if (this.s3.isConfigured()) {
        stored = `renegotiation-terms/${negotiationId}/${randomUUID()}-${sanitizeFileName(input.fileName)}`;
        await this.s3.upload(buffer, stored, mimeType);
      }
      data.termFileUrl = stored;
      data.termFileName = input.fileName;
      data.termMimeType = mimeType;
    }

    const virouOk = input.status === TERM_STATUS.OK && negotiation.termStatus !== TERM_STATUS.OK;
    if (input.status === TERM_STATUS.OK) {
      if (virouOk) {
        data.termStatus = TERM_STATUS.OK;
        data.termConfirmedAt = new Date();
        data.termConfirmedById = userId;
      }
    } else if (input.status === TERM_STATUS.PENDING) {
      data.termStatus = TERM_STATUS.PENDING;
      data.termConfirmedAt = null;
      data.termConfirmedById = null;
    }

    const updated = Object.keys(data).length > 0
      ? await this.negotiationsRepository.update(negotiationId, data)
      : negotiation;

    // Espera a liberação dos boletos futuros: a tela recarrega logo depois e já
    // precisa vê-los gerados. Nunca rejeita (ver RenegotiationEventsService).
    if (virouOk) await this.events.emitTermConfirmed(negotiationId);

    return toNegotiationResponse(updated);
  }
}

// Mesma higiene do nome de arquivo dos comprovantes (CreateReceiptsUseCase).
function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(-100);
}
