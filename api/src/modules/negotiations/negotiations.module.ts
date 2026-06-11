import { Module } from '@nestjs/common';
import { NegotiationsController } from './presentation/negotiations.controller';
import { CreateNegotiationUseCase } from './application/create-negotiation.use-case';
import { ListNegotiationsUseCase } from './application/list-negotiations.use-case';
import { GetNegotiationUseCase } from './application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from './application/update-negotiation.use-case';
import { NegotiationsRepository } from './infra/negotiations.repository';

@Module({
    controllers: [NegotiationsController],
    providers: [
        CreateNegotiationUseCase,
        ListNegotiationsUseCase,
        GetNegotiationUseCase,
        UpdateNegotiationUseCase,
        NegotiationsRepository,
    ],
    exports: [NegotiationsRepository],
})
export class NegotiationsModule { }