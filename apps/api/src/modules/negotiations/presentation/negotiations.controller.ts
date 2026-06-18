import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateNegotiationsUseCase } from '../application/create-negotiations.use-case';
import { ListNegotiationsUseCase } from '../application/list-negotiations.use-case';
import { GetNegotiationUseCase } from '../application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from '../application/update-negotiation.use-case';
import { CloseNegotiationUseCase } from '../application/close-negotiation.use-case';
import { CreateNegotiationDto } from './create-negotiation.dto';
import { UpdateNegotiationDto } from './update-negotiation.dto';
import { CloseNegotiationDto } from './close-negotiation.dto';

@UseGuards(JwtAuthGuard)
@Controller('negotiations')
export class NegotiationsController {
  constructor(
    private readonly createNegotiationsUseCase: CreateNegotiationsUseCase,
    private readonly listNegotiationsUseCase: ListNegotiationsUseCase,
    private readonly getNegotiationUseCase: GetNegotiationUseCase,
    private readonly updateNegotiationUseCase: UpdateNegotiationUseCase,
    private readonly closeNegotiationUseCase: CloseNegotiationUseCase,
  ) {}

  @Get()
  list(@Query('debtorId') debtorId?: string, @Query('status') status?: string) {
    return this.listNegotiationsUseCase.execute(debtorId, status);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getNegotiationUseCase.execute(id);
  }

  @Post()
  create(@Body() dto: CreateNegotiationDto, @CurrentUser() user: { id: string }) {
    return this.createNegotiationsUseCase.execute(dto, user.id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateNegotiationDto) {
    return this.updateNegotiationUseCase.execute(id, dto);
  }

  @Put(':id/close')
  close(@Param('id') id: string, @Body() dto: CloseNegotiationDto) {
    return this.closeNegotiationUseCase.execute(id, dto.reason);
  }
}
