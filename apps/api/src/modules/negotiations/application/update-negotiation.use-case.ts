import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/update-negotiation.dto';
import { NEGOTIATION_STATUS_TO_PRISMA, toNegotiationResponse } from '../domain/negotiations.entity';
import { NegotiationCompletionSideEffectsService } from './negotiation-completion-side-effects.service';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

@Injectable()
export class UpdateNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly completionSideEffects: NegotiationCompletionSideEffectsService,
    private readonly enqueueBigQueryStatus: EnqueueNegotiationStatusUseCase,
  ) {}

  async execute(id: string, dto: UpdateNegotiationDto) {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');

    const data: any = { ...dto };
    if (dto.status) data.status = NEGOTIATION_STATUS_TO_PRISMA[dto.status] ?? dto.status;

    const negotiation = await this.negotiationsRepository.update(id, data);
    const response = toNegotiationResponse(negotiation);

    if (response.status === 'acordado') {
      // O side effect de conclusão já enfileira a devolução ao BigQuery.
      this.completionSideEffects.handle(
        { ...negotiation, customer: (existing as any).customer },
        'acordado',
      ).catch(() => {});
    } else if (dto.status) {
      // Qualquer outra mudança de status também precisa voltar — antes só o
      // acordo voltava, e um PUT que cancelasse ou reabrisse a negociação
      // deixava o BigQuery com o estado anterior.
      await this.enqueueBigQueryStatus.execute(id);
    }

    return response;
  }
}
