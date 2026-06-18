import { DEBTOR_STATUS_FROM_PRISMA, DEBTOR_STATUS_TO_PRISMA } from '../domain/debtors.entity';

export class DebtorMapper {
  static toDomain(prismaRecord: any) {
    const toDate = (v: any) => (!v ? null : new Date(v).toISOString().split('T')[0]);
    const toNum = (v: any) => (v == null ? null : Number(v));
    return {
      ...prismaRecord,
      status: DEBTOR_STATUS_FROM_PRISMA[prismaRecord.status] ?? prismaRecord.status,
      debtAmount: toNum(prismaRecord.debtAmount),
      debtDate: toDate(prismaRecord.debtDate),
      originalPurchaseAmount: toNum(prismaRecord.originalPurchaseAmount),
      purchaseDate: toDate(prismaRecord.purchaseDate),
      installmentAmount: toNum(prismaRecord.installmentAmount),
      defaultStartDate: toDate(prismaRecord.defaultStartDate),
      accruedInterest: toNum(prismaRecord.accruedInterest),
      penalties: toNum(prismaRecord.penalties),
    };
  }

  static toPrisma(domainData: any) {
    const mapped: any = { ...domainData };
    if (domainData.status) {
      mapped.status = DEBTOR_STATUS_TO_PRISMA[domainData.status] ?? domainData.status;
    }
    return mapped;
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => DebtorMapper.toDomain(r));
  }
}
