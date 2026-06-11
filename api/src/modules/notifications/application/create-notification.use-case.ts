import { Injectable } from '@nestjs/common';
import { AppLogger } from '../../../shared/logger/logger.service';

@Injectable()
export class CreateNotificationUseCase {
    constructor(private readonly logger: AppLogger) { }

    async execute(dto: any) {
        this.logger.log(`Notificação criada para usuário ${dto.userId}: ${dto.title}`, 'Notifications');
        return {
            id: `notif-${Date.now()}`,
            ...dto,
            read: false,
            createdAt: new Date().toISOString(),
        };
    }
}