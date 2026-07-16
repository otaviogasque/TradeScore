import { Injectable } from '@nestjs/common';
import { PaymentStatus } from '@prisma/client';
import { PaymentsRepository } from '../infra/payments.repository';

interface ListPaymentsParams {
  customerId?: string;
  negotiationId?: string;
  status?: PaymentStatus;
  page?: number;
  limit?: number;
}

@Injectable()
export class ListPaymentsUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(params: ListPaymentsParams = {}) {
    const page = params.page ?? 1;
    const limit = params.limit ?? 25;
    const where = {
      ...(params.customerId ? { customerId: params.customerId } : {}),
      ...(params.negotiationId ? { negotiationId: params.negotiationId } : {}),
      ...(params.status ? { status: params.status } : {}),
    };

    const { data, total } = await this.paymentsRepository.findMany(where, {
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit };
  }
}
