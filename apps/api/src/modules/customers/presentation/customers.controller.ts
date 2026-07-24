import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateCustomersUseCase } from '../application/create-customers.use-case';
import { ListCustomersUseCase } from '../application/list-customers.use-case';
import { GetCustomerUseCase } from '../application/get-customer.use-case';
import { UpdateCustomerUseCase } from '../application/update-customer.use-case';
import { DeleteCustomerUseCase } from '../application/delete-customer.use-case';
import { ImportCustomersUseCase } from '../application/import-customers.use-case';
import { CreateCustomerNoteUseCase } from '../application/create-customer-note.use-case';
import { ListCustomerNotesUseCase } from '../application/list-customer-notes.use-case';
import { DeleteCustomerNoteUseCase } from '../application/delete-customer-note.use-case';
import { CreateCustomerDto } from './create-customer.dto';
import { UpdateCustomerDto } from './update-customer.dto';
import { CreateCustomerNoteDto } from './create-customer-note.dto';

@Controller('customers')
export class CustomersController {
  constructor(
    private readonly createCustomersUseCase: CreateCustomersUseCase,
    private readonly listCustomersUseCase: ListCustomersUseCase,
    private readonly getCustomerUseCase: GetCustomerUseCase,
    private readonly updateCustomerUseCase: UpdateCustomerUseCase,
    private readonly deleteCustomerUseCase: DeleteCustomerUseCase,
    private readonly importCustomersUseCase: ImportCustomersUseCase,
    private readonly createCustomerNoteUseCase: CreateCustomerNoteUseCase,
    private readonly listCustomerNotesUseCase: ListCustomerNotesUseCase,
    private readonly deleteCustomerNoteUseCase: DeleteCustomerNoteUseCase,
  ) {}

  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('all') all?: string,
    @Query('light') light?: string,
  ) {
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.listCustomersUseCase.execute(search, createdById, p, l, all === 'true', light === 'true');
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.getCustomerUseCase.execute(id, createdById);
  }

  @Post()
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: { id: string }) {
    return this.createCustomersUseCase.execute(dto, user.id);
  }

  @Post('import')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  importCustomers(
    @UploadedFile() file: { buffer: Buffer; originalname: string },
    @CurrentUser() user: { id: string },
  ) {
    return this.importCustomersUseCase.execute(file.buffer, file.originalname, user.id);
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.updateCustomerUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteCustomerUseCase.execute(id);
  }

  @Get(':id/notes')
  listNotes(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.listCustomerNotesUseCase.execute(id, createdById);
  }

  @Post(':id/notes')
  createNote(
    @Param('id') id: string,
    @Body() dto: CreateCustomerNoteDto,
    @CurrentUser() user: { id: string; role: string },
  ) {
    const scopeToCreatedById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.createCustomerNoteUseCase.execute(id, user.id, dto, scopeToCreatedById);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteNote(
    @Param('noteId') noteId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.deleteCustomerNoteUseCase.execute(noteId, user.id, user.role);
  }
}
