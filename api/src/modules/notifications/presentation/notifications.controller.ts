import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { CreateNotificationUseCase } from '../application/create-notification.use-case';
import { CreateNotificationDto } from './notifications.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsController {
    constructor(private readonly createUseCase: CreateNotificationUseCase) { }

    @Post()
    @Roles('admin', 'gestor')
    create(@Body() dto: CreateNotificationDto) {
        return this.createUseCase.execute(dto);
    }
}