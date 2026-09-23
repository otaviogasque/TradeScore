import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';

@Injectable()
export class DeleteNegotiationUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly enqueueBigQueryStatus: EnqueueNegotiationStatusUseCase,
  ) {}

  async execute(id: string): Promise<void> {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');
    // Reverte as parcelas cobertas (RENEGOTIATED -> PENDING/OVERDUE) — sem isso
    // a dívida ficava presa fora do "Total em Aberto" do cliente pra sempre,
    // sem nunca ter sido paga nem cancelada de fato (ver auditoria de segurança).
    await this.negotiationsRepository.softDeleteAndRevertInstallments(id);
    // Devolve como DELETED (ver NegotiationSnapshotRepository): as parcelas
    // voltaram a estar em aberto e o BigQuery não pode seguir mostrando a
    // negociação como ativa. Os vínculos negociação→parcela sobrevivem ao
    // soft-delete, então o snapshot ainda acha os ids de origem.
    await this.enqueueBigQueryStatus.execute(id);
  }
}
