import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/update-negotiation.dto';
import { toNegotiationResponse } from '../domain/negotiations.entity';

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
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string, dto: UpdateNegotiationDto) {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');

    // Campo a campo, e não `{ ...dto }`: o banco só recebe o que esta regra
    // permite, mesmo que um dia o DTO ganhe um campo por engano.
    const data: { plannedInstallments?: number; notes?: string } = {};
    if (dto.plannedInstallments !== undefined) data.plannedInstallments = dto.plannedInstallments;
    if (dto.notes !== undefined) data.notes = dto.notes;

    const negotiation = await this.negotiationsRepository.update(id, data);
    return toNegotiationResponse(negotiation);
  }
}
