import { NEGOTIATION_STATUS_FROM_PRISMA, NEGOTIATION_STATUS_TO_PRISMA } from '../domain/negotiations.entity';

export class NegotiationMapper {
  static toDomain(prismaRecord: any) {
    return {
      ...prismaRecord,
      status: NEGOTIATION_STATUS_FROM_PRISMA[prismaRecord.status] ?? prismaRecord.status,
      originalAmount: prismaRecord.originalAmount != null ? Number(prismaRecord.originalAmount) : null,
      proposedAmount: prismaRecord.proposedAmount != null ? Number(prismaRecord.proposedAmount) : null,
      discountAmount: prismaRecord.discountAmount != null ? Number(prismaRecord.discountAmount) : null,
      discountPercent: prismaRecord.discountPercent != null ? Number(prismaRecord.discountPercent) : null,
      amountRecovered: prismaRecord.amountRecovered != null ? Number(prismaRecord.amountRecovered) : null,
      remainingBalance: prismaRecord.remainingBalance != null ? Number(prismaRecord.remainingBalance) : null,
      createdByName: prismaRecord.createdBy?.name ?? null,
    };
  }

  static toPrisma(domainData: any) {
    const mapped: any = { ...domainData };
    if (domainData.status) {
      mapped.status = NEGOTIATION_STATUS_TO_PRISMA[domainData.status] ?? domainData.status;
    }
    return mapped;
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => NegotiationMapper.toDomain(r));
  }
}
