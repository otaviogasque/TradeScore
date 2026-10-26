import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/update-negotiation.dto';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { needsInstallmentsApproval } from '../domain/negotiation-rules';
import { NegotiationApprovalService } from './negotiation-approval.service';

/**
 * Edição dos campos sem efeito financeiro (ver UpdateNegotiationDto).
 *
 * Antes este caso de uso mudava status e disparava a conclusão (comissão,
 * devolução ao BigQuery) quando o PUT dizia "acordado". Isso saiu com o status do
 * DTO (VULN-007): mudança de status agora só acontece nos caminhos que validam
 * o motivo dela, e são eles que disparam os efeitos.
 */
@Injectable()
export class UpdateNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly negotiationApprovalService: NegotiationApprovalService,
  ) {}

  async execute(id: string, dto: UpdateNegotiationDto) {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');

    // Campo a campo, e não `{ ...dto }`: o banco só recebe o que esta regra
    // permite, mesmo que um dia o DTO ganhe um campo por engano.
    const data: { plannedInstallments?: number; notes?: string } = {};
    if (dto.plannedInstallments !== undefined) data.plannedInstallments = dto.plannedInstallments;
    if (dto.notes !== undefined) data.notes = dto.notes;

    // Aumentar o parcelamento para 24x ou mais depois de salvo pede aprovação,
    // como se a negociação tivesse nascido assim (ver needsInstallmentsApproval).
    if (data.plannedInstallments !== undefined && needsInstallmentsApproval(existing as any, data.plannedInstallments)) {
      await this.negotiationApprovalService.requestInstallmentsApproval(
        id,
        data.plannedInstallments,
        (existing as any).customer?.name,
      );
    }

    const negotiation = await this.negotiationsRepository.update(id, data);
    return toNegotiationResponse(negotiation);
  }
}
