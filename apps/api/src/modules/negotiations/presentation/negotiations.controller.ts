import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { NegociacaoDoOperadorGuard } from '../../../shared/guards/negociacao-do-operador.guard';
import { UpdateRenegotiationTermUseCase } from '../application/update-renegotiation-term.use-case';
import { GetRenegotiationTermFileUseCase } from '../application/get-renegotiation-term-file.use-case';
import { UpdateRenegotiationTermDto } from './update-renegotiation-term.dto';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { RequirePermission } from '../../../shared/decorators/require-permission.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateNegotiationsUseCase } from '../application/create-negotiations.use-case';
import { ListNegotiationsUseCase } from '../application/list-negotiations.use-case';
import { GetNegotiationUseCase } from '../application/get-negotiation.use-case';
import { UpdateNegotiationUseCase } from '../application/update-negotiation.use-case';
import { CloseNegotiationUseCase } from '../application/close-negotiation.use-case';
import { ArchiveNegotiationUseCase } from '../application/archive-negotiation.use-case';
import { DeleteNegotiationUseCase } from '../application/delete-negotiation.use-case';
import { ListDiscardedNegotiationsUseCase } from '../application/list-discarded-negotiations.use-case';
import { RestoreNegotiationUseCase } from '../application/restore-negotiation.use-case';
import { ListNegotiationNotesUseCase } from '../application/list-negotiation-notes.use-case';
import { CreateNegotiationNoteUseCase } from '../application/create-negotiation-note.use-case';
import { DeleteNegotiationNoteUseCase } from '../application/delete-negotiation-note.use-case';
import { ManualApprovalNegotiationUseCase } from '../application/manual-approval-negotiation.use-case';
import { ReviewNegotiationDiscountApprovalUseCase } from '../application/review-negotiation-discount-approval.use-case';
import { CreateNegotiationDto } from './create-negotiation.dto';
import { UpdateNegotiationDto } from './update-negotiation.dto';
import { CloseNegotiationDto } from './close-negotiation.dto';
import { CreateNegotiationNoteDto } from './create-negotiation-note.dto';
import { ReviewDiscountApprovalDto } from './review-discount-approval.dto';

@Controller('negotiations')
export class NegotiationsController {
  constructor(
    private readonly createNegotiationsUseCase: CreateNegotiationsUseCase,
    private readonly listNegotiationsUseCase: ListNegotiationsUseCase,
    private readonly getNegotiationUseCase: GetNegotiationUseCase,
    private readonly updateNegotiationUseCase: UpdateNegotiationUseCase,
    private readonly closeNegotiationUseCase: CloseNegotiationUseCase,
    private readonly archiveNegotiationUseCase: ArchiveNegotiationUseCase,
    private readonly deleteNegotiationUseCase: DeleteNegotiationUseCase,
    private readonly listDiscardedNegotiationsUseCase: ListDiscardedNegotiationsUseCase,
    private readonly restoreNegotiationUseCase: RestoreNegotiationUseCase,
    private readonly listNotesUseCase: ListNegotiationNotesUseCase,
    private readonly createNoteUseCase: CreateNegotiationNoteUseCase,
    private readonly deleteNoteUseCase: DeleteNegotiationNoteUseCase,
    private readonly manualApprovalNegotiationUseCase: ManualApprovalNegotiationUseCase,
    private readonly reviewDiscountApprovalUseCase: ReviewNegotiationDiscountApprovalUseCase,
    private readonly updateRenegotiationTermUseCase: UpdateRenegotiationTermUseCase,
    private readonly getRenegotiationTermFileUseCase: GetRenegotiationTermFileUseCase,
  ) {}

  // Termo de renegociação. Mesma regra de quem emite cobrança (generate_links +
  // operador só na própria negociação): marcar OK é o que libera os boletos
  // futuros, então é um passo de emissão. O parâmetro chama `negotiationId`
  // porque é assim que NegociacaoDoOperadorGuard encontra a negociação.
  @Put(':negotiationId/term')
  @RequirePermission('generate_links')
  @UseGuards(NegociacaoDoOperadorGuard)
  updateTerm(
    @Param('negotiationId') negotiationId: string,
    @Body() dto: UpdateRenegotiationTermDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.updateRenegotiationTermUseCase.execute(negotiationId, dto, user.id);
  }

  @Get(':negotiationId/term/file')
  @UseGuards(NegociacaoDoOperadorGuard)
  getTermFile(@Param('negotiationId') negotiationId: string) {
    return this.getRenegotiationTermFileUseCase.execute(negotiationId);
  }

  @Get()
  list(
    @CurrentUser() user: { id: string; role: string },
    @Query('customerId') customerId?: string,
    @Query('status') status?: string,
    @Query('includeArchived') includeArchived?: string,
    @Query('pendingDiscountApproval') pendingDiscountApproval?: string,
  ) {
    // OPERATORs are always scoped to their own negotiations — even when filtering by customerId.
    // To check whether a customer is locked by another operator, use GET /negotiations/lock?customerId=.
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.listNegotiationsUseCase.execute(
      customerId,
      status,
      createdById,
      includeArchived === 'true',
      pendingDiscountApproval === 'true',
    );
  }

  @Get('lock')
  getLock(@Query('customerId') customerId: string) {
    return this.listNegotiationsUseCase.getActiveLock(customerId);
  }

  // Precisa vir antes de @Get(':id') — senão "discarded" seria capturado como um id.
  @Get('discarded')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  listDiscarded(@Query('customerId') customerId?: string) {
    return this.listDiscardedNegotiationsUseCase.execute(customerId);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.getNegotiationUseCase.execute(id, createdById);
  }

  @Post()
  @RequirePermission('create_negotiation')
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

  @Post(':id/manual-approval')
  @RequirePermission('mark_adimplente')
  @HttpCode(HttpStatus.OK)
  manualApproval(@Param('id') id: string) {
    return this.manualApprovalNegotiationUseCase.execute(id);
  }

  @Put(':id/discount-approval')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  reviewDiscountApproval(
    @Param('id') id: string,
    @Body() dto: ReviewDiscountApprovalDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.reviewDiscountApprovalUseCase.execute(id, dto, user.id);
  }

  @Put(':id/archive')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  archive(@Param('id') id: string) {
    return this.archiveNegotiationUseCase.execute(id);
  }

  @Delete(':id')
  @RequirePermission('delete_negotiation')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.deleteNegotiationUseCase.execute(id);
  }

  @Post(':id/restore')
  @Roles('ADMIN', 'DEV')
  restore(@Param('id') id: string) {
    return this.restoreNegotiationUseCase.execute(id);
  }

  @Get(':id/notes')
  listNotes(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    const createdById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.listNotesUseCase.execute(id, createdById);
  }

  @Post(':id/notes')
  createNote(
    @Param('id') id: string,
    @Body() dto: CreateNegotiationNoteDto,
    @CurrentUser() user: { id: string; role: string },
  ) {
    const scopeToCreatedById = user.role === 'OPERATOR' ? user.id : undefined;
    return this.createNoteUseCase.execute(id, user.id, dto.content, scopeToCreatedById);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteNote(
    @Param('noteId') noteId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.deleteNoteUseCase.execute(noteId, user.id, user.role);
  }
}
