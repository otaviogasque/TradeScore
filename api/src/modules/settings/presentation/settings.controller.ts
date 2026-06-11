import { Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { GetSettingsUseCase } from '../application/get-settings.use-case';
import { UpdateSettingsUseCase } from '../application/update-settings.use-case';
import { UpdateSettingsDto } from './settings.dto';
import { JwtAuthGuard } from '../../auth/presentation/auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
    constructor(
        private readonly getUseCase: GetSettingsUseCase,
        private readonly updateUseCase: UpdateSettingsUseCase,
    ) { }

    @Get()
    @Roles('admin', 'gestor')
    get() {
        return this.getUseCase.execute();
    }

    @Put()
    @Roles('admin')
    update(@Body() dto: UpdateSettingsDto) {
        return this.updateUseCase.execute(dto);
    }
}