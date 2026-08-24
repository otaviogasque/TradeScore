import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { ListCampaignsUseCase } from '../application/list-campaigns.use-case';
import { CreateCampaignUseCase } from '../application/create-campaign.use-case';
import { UpdateCampaignUseCase } from '../application/update-campaign.use-case';
import { DeleteCampaignUseCase } from '../application/delete-campaign.use-case';
import { CreateCampaignDto } from './create-campaign.dto';
import { UpdateCampaignDto } from './update-campaign.dto';

@Controller('campaigns')
export class CampaignsController {
  constructor(
    private readonly listUseCase: ListCampaignsUseCase,
    private readonly createUseCase: CreateCampaignUseCase,
    private readonly updateUseCase: UpdateCampaignUseCase,
    private readonly deleteUseCase: DeleteCampaignUseCase,
  ) {}

  // Aberta a qualquer usuário autenticado — o seletor de campanha na criação
  // de negociação precisa disso pra qualquer OPERATOR, não só ADMIN/DEV/MANAGER.
  @Get()
  list(@Query('onlyActive') onlyActive?: string) {
    return this.listUseCase.execute(onlyActive === 'true');
  }

  @Post()
  @Roles('ADMIN', 'DEV', 'MANAGER')
  create(@Body() dto: CreateCampaignDto) {
    return this.createUseCase.execute(dto);
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    return this.updateUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteUseCase.execute(id);
  }
}
