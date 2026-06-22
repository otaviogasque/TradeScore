import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class DeleteNegotiationUseCase {
  constructor(private readonly negotiationsRepository: NegotiationsRepository) {}

  async execute(id: string): Promise<void> {
    const existing = await this.negotiationsRepository.findById(id);
    if (!existing) throw new NotFoundException('Negociação não encontrada');
    await this.negotiationsRepository.softDelete(id);
  }
}
