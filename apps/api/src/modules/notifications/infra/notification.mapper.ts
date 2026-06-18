export class NotificationMapper {
  static toDomain(prismaRecord: any) {
    return { ...prismaRecord };
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => NotificationMapper.toDomain(r));
  }
}
