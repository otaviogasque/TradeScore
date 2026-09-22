import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { CreateCustomersUseCase } from '../application/create-customers.use-case';
import { ManageAddressesUseCase } from '../application/manage-addresses.use-case';
import { AddressDto } from './address.dto';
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
import { SetCustomerBlacklistUseCase } from '../application/set-customer-blacklist.use-case';
import { BlacklistCustomerDto } from './blacklist-customer.dto';

/**
 * Só OPERATOR é restrito à própria carteira; ADMIN/DEV/MANAGER enxergam tudo.
 * `undefined` (e não o id) é o que sinaliza "sem restrição" lá embaixo.
 */
function escopoDoOperador(user: { id: string; role: string }): string | undefined {
  return user.role === 'OPERATOR' ? user.id : undefined;
}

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
    private readonly manageAddressesUseCase: ManageAddressesUseCase,
    private readonly setCustomerBlacklistUseCase: SetCustomerBlacklistUseCase,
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

  // Sem @Roles: o operador corrige o cadastro dos clientes DELE (ver
  // findByIdOwnedBy — posse, não a carteira livre). Excluir segue MANAGER+.
  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.updateCustomerUseCase.execute(id, dto, escopoDoOperador(user));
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

  // ---- Blacklist ---------------------------------------------------------
  // Rota própria, e não um campo no PUT /customers/:id, por dois motivos: o PUT
  // é cadastro (nome, contato, endereço) e blacklist é decisão de operação; e
  // marcar precisa registrar quem marcou, que vem do token e não do corpo.
  //
  // MANAGER/ADMIN/DEV: blacklist tira um cliente da fila de receita e bloqueia
  // negociação e cobrança dele (ver assertCustomerNotBlacklisted). Se o operador
  // pudesse marcar, poderia esvaziar a própria carteira de casos difíceis.

  @Post(':id/blacklist')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  blacklist(
    @Param('id') id: string,
    @Body() dto: BlacklistCustomerDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.setCustomerBlacklistUseCase.add(id, dto.reason, user.id);
  }

  @Delete(':id/blacklist')
  @Roles('ADMIN', 'DEV', 'MANAGER')
  removeFromBlacklist(@Param('id') id: string) {
    return this.setCustomerBlacklistUseCase.remove(id);
  }

  // ---- Endereços ---------------------------------------------------------
  // Um cliente pode ter vários. Antes cabia um só, em 5 campos soltos no próprio
  // Customer — que agora são espelho do principal (ver AddressesRepository).

  // As rotas de endereço não têm @Roles de propósito — operador precisa manter o
  // endereço de cobrança dos clientes dele. O que elas precisam é do escopo, que
  // vai no `escopoDoOperador` abaixo, igual ao @Get(':id').
  @Get(':id/addresses')
  listAddresses(@Param('id') id: string, @CurrentUser() user: { id: string; role: string }) {
    return this.manageAddressesUseCase.list(id, escopoDoOperador(user));
  }

  @Post(':id/addresses')
  createAddress(
    @Param('id') id: string,
    @Body() dto: AddressDto,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.manageAddressesUseCase.create(id, dto, escopoDoOperador(user));
  }

  @Put(':id/addresses/:addressId')
  updateAddress(
    @Param('id') id: string,
    @Param('addressId') addressId: string,
    @Body() dto: AddressDto,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.manageAddressesUseCase.update(id, addressId, dto, escopoDoOperador(user));
  }

  // Rota própria porque promover exige despromover o anterior na mesma transação —
  // não é um campo que se manda no PUT.
  @Patch(':id/addresses/:addressId/primary')
  setPrimaryAddress(
    @Param('id') id: string,
    @Param('addressId') addressId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.manageAddressesUseCase.setPrimary(id, addressId, escopoDoOperador(user));
  }

  @Delete(':id/addresses/:addressId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAddress(
    @Param('id') id: string,
    @Param('addressId') addressId: string,
    @CurrentUser() user: { id: string; role: string },
  ) {
    await this.manageAddressesUseCase.remove(id, addressId, escopoDoOperador(user));
  }
}
