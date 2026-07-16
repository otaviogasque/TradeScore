import { SyncLockRepository } from './sync-lock.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('SyncLockRepository', () => {
  let prisma: {
    syncLock: { create: jest.Mock; update: jest.Mock; deleteMany: jest.Mock; findUnique: jest.Mock };
  };
  let repository: SyncLockRepository;

  beforeEach(() => {
    prisma = {
      syncLock: {
        create: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };
    repository = new SyncLockRepository(prisma as unknown as PrismaService);
  });

  describe('tryAcquire', () => {
    it('retorna true quando consegue criar a linha do lock', async () => {
      prisma.syncLock.create.mockResolvedValue({ id: 'financial-sync' });

      const acquired = await repository.tryAcquire();

      expect(acquired).toBe(true);
      expect(prisma.syncLock.create).toHaveBeenCalledWith({ data: { id: 'financial-sync' } });
    });

    it('retorna false quando o lock já existe (violação de PK, código P2002)', async () => {
      prisma.syncLock.create.mockRejectedValue({ code: 'P2002' });

      const acquired = await repository.tryAcquire();

      expect(acquired).toBe(false);
    });

    it('propaga qualquer outro erro que não seja P2002', async () => {
      prisma.syncLock.create.mockRejectedValue({ code: 'P1001', message: 'DB indisponível' });

      await expect(repository.tryAcquire()).rejects.toEqual({ code: 'P1001', message: 'DB indisponível' });
    });
  });

  describe('release', () => {
    it('remove a linha do lock', async () => {
      prisma.syncLock.deleteMany.mockResolvedValue({ count: 1 });

      await repository.release();

      expect(prisma.syncLock.deleteMany).toHaveBeenCalledWith({ where: { id: 'financial-sync' } });
    });
  });
});
