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

    // Parcela com vencimento no passado já nasce OVERDUE — sem isso o read model
    // (deriveCustomerSummary) não marcaria o cliente como vencido, já que não há
    // job que vire PENDING→OVERDUE por data em lançamentos manuais.
    const now = new Date();
    const title = await this.financialTitlesRepository.create({
      customerId: dto.customerId,
      description: dto.description,
      costCenter: dto.costCenter,
      unit: dto.unit,
      paymentMethod: dto.paymentMethod,
      totalInstallments: dto.totalInstallments,
      totalAmount: dto.totalAmount,
      installments: dto.installments.map((i) => {
        const dueDate = new Date(i.dueDate);
        return {
          sequenceNumber: i.sequenceNumber,
          dueDate,
          amount: i.amount,
          status: (dueDate < now ? 'OVERDUE' : 'PENDING') as 'PENDING' | 'OVERDUE',
        };
      }),
    });

    return toFinancialTitleResponse(title);
  }
}
