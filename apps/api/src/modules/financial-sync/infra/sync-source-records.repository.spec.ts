import { SyncSourceRecordsRepository } from './sync-source-records.repository';
import { PrismaService } from '../../../infra/prisma/prisma.service';

describe('SyncSourceRecordsRepository', () => {
  let prisma: { syncSourceRecord: { findMany: jest.Mock; createMany: jest.Mock } };
  let repository: SyncSourceRecordsRepository;

  beforeEach(() => {
    prisma = { syncSourceRecord: { findMany: jest.fn(), createMany: jest.fn() } };
    repository = new SyncSourceRecordsRepository(prisma as unknown as PrismaService);
  });

  describe('createMany', () => {
    it('processa em lotes quando excede o tamanho máximo de um createMany e soma os counts', async () => {
      const records = Array.from({ length: 7000 }, (_, i) => ({
        syncRunId: 'run-1',
        sourceSystem: 'bigquery_inadimplentes',
        externalId: `ext-${i}`,
        action: 'CREATED' as const,
        rawPayload: {},
      }));
      prisma.syncSourceRecord.createMany.mockImplementation(async ({ data }) => ({ count: data.length }));

      const result = await repository.createMany(records);

      expect(prisma.syncSourceRecord.createMany).toHaveBeenCalledTimes(3);
      expect(result).toEqual({ count: 7000 });
    });

    it('não chama o banco quando a lista de registros está vazia', async () => {
      const result = await repository.createMany([]);
      expect(prisma.syncSourceRecord.createMany).not.toHaveBeenCalled();
      expect(result).toEqual({ count: 0 });
    });
  });

  describe('findCreatedExternalIds', () => {
    it('processa em lotes quando excede o tamanho máximo de um IN (...) e agrega o resultado', async () => {
      const externalIds = Array.from({ length: 45000 }, (_, i) => `ext-${i}`);
      prisma.syncSourceRecord.findMany.mockImplementation(async ({ where }) => {
        return (where.externalId.in as string[]).map((externalId: string) => ({ externalId }));
      });

      const result = await repository.findCreatedExternalIds('bigquery_inadimplentes', externalIds);

      expect(prisma.syncSourceRecord.findMany).toHaveBeenCalledTimes(3);
      expect(result.size).toBe(45000);
      expect(result.has('ext-0')).toBe(true);
      expect(result.has('ext-44999')).toBe(true);
    });

    it('não chama o banco quando a lista de externalIds está vazia', async () => {
      const result = await repository.findCreatedExternalIds('bigquery_inadimplentes', []);
      expect(prisma.syncSourceRecord.findMany).not.toHaveBeenCalled();
      expect(result.size).toBe(0);
    });
  });

  describe('findFinancialTitleIdsByGroupKeys', () => {
    it('processa em lotes e mescla os resultados de todas as páginas num único Map', async () => {
      const groupKeys = Array.from({ length: 45000 }, (_, i) => `group-${i}`);
      prisma.syncSourceRecord.findMany.mockImplementation(async ({ where }) => {
        return (where.externalGroupId.in as string[]).map((externalGroupId: string) => ({
          externalGroupId,
          financialTitleId: `title-${externalGroupId}`,
        }));
      });

      const result = await repository.findFinancialTitleIdsByGroupKeys('bigquery_inadimplentes', groupKeys);

      expect(prisma.syncSourceRecord.findMany).toHaveBeenCalledTimes(3);
      expect(result.size).toBe(45000);
      expect(result.get('group-0')).toBe('title-group-0');
    });
  });
});
