import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { CreateNegotiationDto } from '../presentation/negotiations.dto';

@Injectable()
export class CreateNegotiationUseCase {
    constructor(private readonly negotiationsRepository: NegotiationsRepository) { }

    async execute(dto: CreateNegotiationDto) {
        const remainingBalance = dto.proposedAmount;
        const amountRecovered = 0;

        return this.negotiationsRepository.create({
            ...dto,
            remainingBalance,
            amountRecovered,
            status: 'em_negociacao',
        });
    }
}