import { Injectable } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/negotiations.dto';

@Injectable()
export class UpdateNegotiationUseCase {
    constructor(private readonly negotiationsRepository: NegotiationsRepository) { }

    async execute(id: string, dto: UpdateNegotiationDto) {
        return this.negotiationsRepository.update(id, dto);
    }
}