import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { DeleteDebtorNoteUseCase } from './delete-debtor-note.use-case';
import { DebtorsRepository } from '../infra/debtors.repository';

const NOTE_OWNER_ID = 'usr-operator-001';
const OTHER_USER_ID = 'usr-operator-002';

const mockNote = {
  id: 'note-001',
  debtorId: 'debtor-001',
  userId: NOTE_OWNER_ID,
  content: 'Anotação de teste',
  createdAt: new Date(),
};

const mockRepo: Partial<DebtorsRepository> = {
  findNoteById: jest.fn(),
  deleteNote: jest.fn().mockResolvedValue(undefined),
};

describe('DeleteDebtorNoteUseCase', () => {
  let useCase: DeleteDebtorNoteUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new DeleteDebtorNoteUseCase(mockRepo as DebtorsRepository);
    (mockRepo.findNoteById as jest.Mock).mockResolvedValue(mockNote);
  });

  // ─── Nota não encontrada ─────────────────────────────────────────────────────

  it('lança NotFoundException quando nota não existe', async () => {
    (mockRepo.findNoteById as jest.Mock).mockResolvedValue(null);
    await expect(useCase.execute('ghost-note', NOTE_OWNER_ID, 'OPERATOR')).rejects.toThrow(NotFoundException);
  });

  // ─── OPERATOR ────────────────────────────────────────────────────────────────

  it('OPERATOR deleta sua própria nota com sucesso', async () => {
    await expect(useCase.execute('note-001', NOTE_OWNER_ID, 'OPERATOR')).resolves.toBeUndefined();
    expect(mockRepo.deleteNote).toHaveBeenCalledWith('note-001');
  });

  it('OPERATOR não pode deletar nota de outro usuário', async () => {
    await expect(useCase.execute('note-001', OTHER_USER_ID, 'OPERATOR')).rejects.toThrow(ForbiddenException);
    expect(mockRepo.deleteNote).not.toHaveBeenCalled();
  });

  // ─── MANAGER — apenas próprias notas ────────────────────────────────────────

  it('MANAGER deleta sua própria nota com sucesso', async () => {
    await expect(useCase.execute('note-001', NOTE_OWNER_ID, 'MANAGER')).resolves.toBeUndefined();
    expect(mockRepo.deleteNote).toHaveBeenCalledWith('note-001');
  });

  it('MANAGER não pode deletar nota de outro usuário (IDOR bloqueado)', async () => {
    await expect(useCase.execute('note-001', OTHER_USER_ID, 'MANAGER')).rejects.toThrow(ForbiddenException);
    expect(mockRepo.deleteNote).not.toHaveBeenCalled();
  });

  // ─── ADMIN / DEV — acesso irrestrito ────────────────────────────────────────

  it('ADMIN pode deletar nota de qualquer usuário', async () => {
    await expect(useCase.execute('note-001', OTHER_USER_ID, 'ADMIN')).resolves.toBeUndefined();
    expect(mockRepo.deleteNote).toHaveBeenCalledWith('note-001');
  });

  it('DEV pode deletar nota de qualquer usuário', async () => {
    await expect(useCase.execute('note-001', OTHER_USER_ID, 'DEV')).resolves.toBeUndefined();
    expect(mockRepo.deleteNote).toHaveBeenCalledWith('note-001');
  });
});
