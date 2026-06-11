import { Injectable } from '@nestjs/common';
import { AppLogger } from '../../../shared/logger/logger.service';

@Injectable()
export class UpdateSettingsUseCase {
    constructor(private readonly logger: AppLogger) { }

    async execute(dto: any) {
        this.logger.log(`Configurações atualizadas: ${JSON.stringify(dto)}`, 'Settings');
        return { ...dto, updatedAt: new Date().toISOString() };
    }
}