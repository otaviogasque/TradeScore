import { Injectable } from '@nestjs/common';

@Injectable()
export class GetSettingsUseCase {
    async execute() {
        return {
            systemName: 'TradeScore',
            maxDiscountPercent: 100,
            allowManualApproval: true,
            defaultCurrency: 'BRL',
            sessionTimeoutMinutes: 60,
        };
    }
}