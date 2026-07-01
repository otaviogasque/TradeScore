import { DEFAULT_COMMISSION_PERCENTAGE } from '../domain/commission.entity';

export class CommissionMapper {
  static toDomain(prismaRecord: any) {
    return {
      ...prismaRecord,
      totalRecovered: prismaRecord.totalRecovered != null ? Number(prismaRecord.totalRecovered) : 0,
      effectiveRate: prismaRecord.effectiveRate ?? DEFAULT_COMMISSION_PERCENTAGE,
      commission: prismaRecord.commission != null ? Number(prismaRecord.commission) : 0,
    };
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => CommissionMapper.toDomain(r));
  }
}
