import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateNegotiationsUseCase } from '../application/create-negotiations.use-case';
import { ListNegotiationsUseCase } from '../application/list-negotiations.use-case';
import { GetNegotiationUseCase } from '../application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from '../application/update-negotiation.use-case';
import { CloseNegotiationUseCase } from '../application/close-negotiation.use-case';
import { DeleteNegotiationUseCase } from '../application/delete-negotiation.use-case';
import { ListNegotiationNotesUseCase } from '../application/list-negotiation-notes.use-case';
import { CreateNegotiationNoteUseCase } from '../application/create-negotiation-note.use-case';
import { DeleteNegotiationNoteUseCase } from '../application/delete-negotiation-note.use-case';
import { CreateNegotiationDto } from './create-negotiation.dto';
import { UpdateNegotiationDto } from './update-negotiation.dto';
import { CloseNegotiationDto } from './close-negotiation.dto';
import { CreateNegotiationNoteDto } from './create-negotiation-note.dto';

@Controller('negotiations')
export class NegotiationsController {
  constructor(
    private readonly createNegotiationsUseCase: CreateNegotiationsUseCase,
    private readonly listNegotiationsUseCase: ListNegotiationsUseCase,
    private readonly getNegotiationUseCase: GetNegotiationUseCase,
    private readonly updateNegotiationUseCase: UpdateNegotiationUseCase,
    private readonly closeNegotiationUseCase: CloseNegotiationUseCase,
    private readonly deleteNegotiationUseCase: DeleteNegotiationUseCase,
    private readonly listNotesUseCase: ListNegotiationNotesUseCase,
    private readonly createNoteUseCase: CreateNegotiationNoteUseCase,
    private readonly deleteNoteUseCase: DeleteNegotiationNoteUseCase,
  ) {}

  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('debtorId') debtorId?: string,
    @Query('status') status?: string,
  ) {
    // when viewing a specific debtor's profile, return all negotiations (no operator scoping)
    // so the frontend can detect if another operator already has an active negotiation
    const createdById = user.role === 'OPERATOR' && !debtorId ? user.id : undefined;
    return this.listNegotiationsUseCase.execute(debtorId, status, createdById);
  }

  @Get('lock')
  getLock(@Query('debtorId') debtorId: string) {
    return this.listNegotiationsUseCase.getActiveLock(debtorId);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.getNegotiationUseCase.execute(id);
  }

  @Post()
  create(@Body() dto: CreateNegotiationDto, @CurrentUser() user: { id: string; role: string }) {
    return this.createNegotiationsUseCase.execute(dto, user.id, user.role);
  }

  @Put(':id')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  update(@Param('id') id: string, @Body() dto: UpdateNegotiationDto) {
    return this.updateNegotiationUseCase.execute(id, dto);
  }

  @Put(':id/close')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  close(@Param('id') id: string, @Body() dto: CloseNegotiationDto) {
    return this.closeNegotiationUseCase.execute(id, dto.reason);
  }

  @Delete(':id')
  @Roles('ADMIN', 'DEV')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteNegotiationUseCase.execute(id);
  }

  @Get(':id/notes')
  listNotes(@Param('id') id: string) {
    return this.listNotesUseCase.execute(id);
  }

  @Post(':id/notes')
  createNote(
    @Param('id') id: string,
    @Body() dto: CreateNegotiationNoteDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.createNoteUseCase.execute(id, user.id, dto.content);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteNote(@Param('noteId') noteId: string) {
    return this.deleteNoteUseCase.execute(noteId);
  }
}
