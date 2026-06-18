import { RECEIPT_STATUS_FROM_PRISMA, RECEIPT_STATUS_TO_PRISMA } from '../domain/receipts.entity';

export class ReceiptMapper {
  static toDomain(prismaRecord: any) {
    return {
      ...prismaRecord,
      status: RECEIPT_STATUS_FROM_PRISMA[prismaRecord.status] ?? prismaRecord.status,
    };
  }

  static toPrisma(domainData: any) {
    const mapped: any = { ...domainData };
    if (domainData.status) {
      mapped.status = RECEIPT_STATUS_TO_PRISMA[domainData.status] ?? domainData.status;
    }
    return mapped;
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => ReceiptMapper.toDomain(r));
  }
}
