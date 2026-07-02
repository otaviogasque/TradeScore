import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateDebtorsUseCase } from '../application/create-debtors.use-case';
import { ListDebtorsUseCase } from '../application/list-debtors.use-case';
import { GetDebtorUseCase } from '../application/get-debtor.use-case';
import { UpdateDebtorUseCase } from '../application/update-debtor.use-case';
import { DeleteDebtorUseCase } from '../application/delete-debtor.use-case';
import { ImportDebtorsUseCase } from '../application/import-debtors.use-case';
import { CreateDebtorNoteUseCase } from '../application/create-debtor-note.use-case';
import { ListDebtorNotesUseCase } from '../application/list-debtor-notes.use-case';
import { DeleteDebtorNoteUseCase } from '../application/delete-debtor-note.use-case';
import { CreateDebtorDto } from './create-debtor.dto';
import { UpdateDebtorDto } from './update-debtor.dto';
import { CreateDebtorNoteDto } from './create-debtor-note.dto';

@Controller('debtors')
export class DebtorsController {
  constructor(
    private readonly createDebtorsUseCase: CreateDebtorsUseCase,
    private readonly listDebtorsUseCase: ListDebtorsUseCase,
    private readonly getDebtorUseCase: GetDebtorUseCase,
    private readonly updateDebtorUseCase: UpdateDebtorUseCase,
    private readonly deleteDebtorUseCase: DeleteDebtorUseCase,
    private readonly importDebtorsUseCase: ImportDebtorsUseCase,
    private readonly createDebtorNoteUseCase: CreateDebtorNoteUseCase,
    private readonly listDebtorNotesUseCase: ListDebtorNotesUseCase,
    private readonly deleteDebtorNoteUseCase: DeleteDebtorNoteUseCase,
  ) {}

  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const p = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit ?? '25', 10) || 25));
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.listDebtorsUseCase.execute(status, search, createdById, p, l);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getDebtorUseCase.execute(id);
  }

  @Post()
  create(@Body() dto: CreateDebtorDto, @CurrentUser() user: { id: string }) {
    return this.createDebtorsUseCase.execute(dto, user.id);
  }

  @Post('import')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  importDebtors(
    @UploadedFile() file: { buffer: Buffer; originalname: string },
    @CurrentUser() user: { id: string },
  ) {
    return this.importDebtorsUseCase.execute(file.buffer, file.originalname, user.id);
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateDebtorDto) {
    return this.updateDebtorUseCase.execute(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteDebtorUseCase.execute(id);
  }

  @Get(':id/notes')
  listNotes(@Param('id') id: string) {
    return this.listDebtorNotesUseCase.execute(id);
  }

  @Post(':id/notes')
  createNote(
    @Param('id') id: string,
    @Body() dto: CreateDebtorNoteDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.createDebtorNoteUseCase.execute(id, user.id, dto);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteNote(
    @Param('noteId') noteId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.deleteDebtorNoteUseCase.execute(noteId, user.id, user.role);
  }
}
