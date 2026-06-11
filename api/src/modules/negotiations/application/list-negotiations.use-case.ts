import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';

@Injectable()
export class ListNegotiationsUseCase {
    constructor(private readonly negotiationsRepository: NegotiationsRepository) { }

    async execute(filters?: { debtorId?: string; status?: string }) {
        return this.negotiationsRepository.findAll(filters);
    }
}