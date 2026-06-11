import { Injectable, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class GetNegotiationUseCase {
    constructor(private readonly negotiationsRepository: NegotiationsRepository) { }

    async execute(id: string) {
        const negotiation = await this.negotiationsRepository.findById(id);
        if (!negotiation) {
            throw new NotFoundException('Negociação não encontrada');
        }
        return negotiation;
    }
}