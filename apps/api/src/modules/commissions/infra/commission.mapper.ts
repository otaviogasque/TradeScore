import { DEFAULT_COMMISSION_RATE } from '../domain/commission.entity';

export class CommissionMapper {
  static toDomain(prismaRecord: any) {
    return {
      ...prismaRecord,
      totalRecovered: prismaRecord.totalRecovered != null ? Number(prismaRecord.totalRecovered) : 0,
      commissionRate: prismaRecord.commissionRate ?? DEFAULT_COMMISSION_RATE,
      commission: prismaRecord.commission != null ? Number(prismaRecord.commission) : 0,
    };
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => CommissionMapper.toDomain(r));
  }
}
