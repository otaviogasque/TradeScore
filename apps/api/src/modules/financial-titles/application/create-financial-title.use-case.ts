import { Injectable, NotFoundException } from '@nestjs/common';
import { FinancialTitlesRepository } from '../infra/financial-titles.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { CreateFinancialTitleDto } from '../presentation/create-financial-title.dto';
import { toFinancialTitleResponse } from '../domain/financial-title.entity';

@Injectable()
export class CreateFinancialTitleUseCase {
  constructor(
    private readonly financialTitlesRepository: FinancialTitlesRepository,
    private readonly customersRepository: CustomersRepository,
  ) {}

  async execute(dto: CreateFinancialTitleDto) {
    const customer = await this.customersRepository.findById(dto.customerId);
    if (!customer) throw new NotFoundException('Cliente não encontrado');

    const title = await this.financialTitlesRepository.create({
      customerId: dto.customerId,
      description: dto.description,
      costCenter: dto.costCenter,
      unit: dto.unit,
      paymentMethod: dto.paymentMethod,
      totalInstallments: dto.totalInstallments,
      totalAmount: dto.totalAmount,
      installments: dto.installments.map((i) => ({
        sequenceNumber: i.sequenceNumber,
        dueDate: new Date(i.dueDate),
        amount: i.amount,
      })),
    });

    return toFinancialTitleResponse(title);
  }
}
