import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class DeleteNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');
    // Reverte as parcelas cobertas (RENEGOTIATED -> PENDING/OVERDUE) — sem isso
    // a dívida ficava presa fora do "Total em Aberto" do cliente pra sempre,
    // sem nunca ter sido paga nem cancelada de fato (ver auditoria de segurança).
    await this.negotiationsRepository.softDeleteAndRevertInstallments(id);
  }
}
