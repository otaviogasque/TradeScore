export class AuditMapper {
  static toDomain(prismaRecord: any) {
    return {
      ...prismaRecord,
      userName: prismaRecord.user?.name ?? null,
      user: undefined,
    };
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => AuditMapper.toDomain(r));
  }
}
