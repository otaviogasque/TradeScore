import { PAYMENT_STATUS_FROM_PRISMA, PAYMENT_STATUS_TO_PRISMA } from '../domain/payments.entity';

export class PaymentMapper {
  static toDomain(prismaRecord: any) {
    const { amount, ...rest } = prismaRecord;
    return {
      ...rest,
      valor: amount != null ? Number(amount) : null,
      status: PAYMENT_STATUS_FROM_PRISMA[rest.status] ?? rest.status,
    };
  }

  static toPrisma(domainData: any) {
    const { valor, ...rest } = domainData;
    const mapped: any = { ...rest };
    if (valor !== undefined) mapped.amount = valor;
    if (domainData.status) {
      mapped.status = PAYMENT_STATUS_TO_PRISMA[domainData.status] ?? domainData.status;
    }
    return mapped;
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => PaymentMapper.toDomain(r));
  }
}

export class PaymentMethodMapper {
  static toDomain(prismaRecord: any) {
    return {
      ...prismaRecord,
      minInstallmentValue:
        prismaRecord.minInstallmentValue != null ? Number(prismaRecord.minInstallmentValue) : 0,
    };
  }

  static toDomainList(prismaRecords: any[]) {
    return prismaRecords.map(r => PaymentMethodMapper.toDomain(r));
  }
}
