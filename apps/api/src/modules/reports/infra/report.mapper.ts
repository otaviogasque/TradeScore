export class ReportMapper {
  static toNumber(val: any): number {
    if (val == null) return 0;
    return Number(val);
  }

  static toSummaryDomain(prismaData: any) {
    return {
      ...prismaData,
      amountRecovered: ReportMapper.toNumber(prismaData.amountRecovered),
      totalProposed: ReportMapper.toNumber(prismaData.totalProposed),
    };
  }

  static toNegotiationPeriodDomain(prismaRecord: any, statusMap: Record<string, string>) {
    return {
      ...prismaRecord,
      status: statusMap[prismaRecord.status] ?? prismaRecord.status,
      proposedAmount: ReportMapper.toNumber(prismaRecord.proposedAmount),
      amountRecovered: ReportMapper.toNumber(prismaRecord.amountRecovered),
    };
  }
}
