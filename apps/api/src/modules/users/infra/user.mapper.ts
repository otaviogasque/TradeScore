import { ROLE_FROM_PRISMA, ROLE_TO_PRISMA } from '../domain/users.entity';

export class UserMapper {
  static toDomain(prismaRecord: any) {
    const { passwordHash, refreshTokenHash, ...rest } = prismaRecord;
    return {
      ...rest,
      role: ROLE_FROM_PRISMA[rest.role] ?? rest.role,
    };
  }

  static toPrisma(domainData: any) {
    const mapped: any = { ...domainData };
    if (domainData.role) {
      mapped.role = ROLE_TO_PRISMA[domainData.role] ?? domainData.role;
    }
    return mapped;
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => UserMapper.toDomain(r));
  }
}
