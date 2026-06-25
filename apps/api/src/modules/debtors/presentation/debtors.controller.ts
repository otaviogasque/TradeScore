import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateDebtorsUseCase } from '../application/create-debtors.use-case';
import { ListDebtorsUseCase } from '../application/list-debtors.use-case';
import { GetDebtorUseCase } from '../application/get-debtor.use-case';
import { UpdateDebtorUseCase } from '../application/update-debtor.use-case';
import { DeleteDebtorUseCase } from '../application/delete-debtor.use-case';
import { CreateDebtorDto } from './create-debtor.dto';
import { UpdateDebtorDto } from './update-debtor.dto';

@Controller('debtors')
export class DebtorsController {
  constructor(
    private readonly createDebtorsUseCase: CreateDebtorsUseCase,
    private readonly listDebtorsUseCase: ListDebtorsUseCase,
    private readonly getDebtorUseCase: GetDebtorUseCase,
    private readonly updateDebtorUseCase: UpdateDebtorUseCase,
    private readonly deleteDebtorUseCase: DeleteDebtorUseCase,
  ) {}

  @Get()
  list(@Query('status') status?: string, @Query('search') search?: string) {
    return this.listDebtorsUseCase.execute(status, search);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getDebtorUseCase.execute(id);
  }

  @Post()
  @Roles('ADMIN', 'MANAGER')
  create(@Body() dto: CreateDebtorDto, @CurrentUser() user: { id: string }) {
    return this.createDebtorsUseCase.execute(dto, user.id);
  }

  @Put(':id')
  @Roles('ADMIN', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateDebtorDto) {
    return this.updateDebtorUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'MANAGER')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteDebtorUseCase.execute(id);
  }
}
