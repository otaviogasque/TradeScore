import { Injectable } from '@nestjs/common';
import { DebtorsRepository } from '../infra/debtors.repository';
import { CreateDebtorDto } from '../presentation/debtors.dto';
import { DEBTOR_STATUS_TO_PRISMA, toDebtorResponse } from '../domain/debtors.entity';

@Injectable()
export class CreateDebtorsUseCase {
  constructor(private readonly debtorsRepository: DebtorsRepository) {}

  async execute(dto: CreateDebtorDto, createdById: string) {
    const debtor = await this.debtorsRepository.create({
      name: dto.name,
      cpfCnpj: dto.cpfCnpj,
      email: dto.email,
      phone: dto.phone,
      address: dto.address,
      city: dto.city,
      state: dto.state,
      zipCode: dto.zipCode,
      country: dto.country,
      profession: dto.profession,
      product: dto.product,
      tag: dto.tag,
      seller: dto.seller,
      notes: dto.notes,
      status: dto.status ? (DEBTOR_STATUS_TO_PRISMA[dto.status] as any) : undefined,
      debtAmount: dto.debtAmount,
      debtDate: dto.debtDate ? new Date(dto.debtDate) : undefined,
      createdById,
    });
    return toDebtorResponse(debtor);
  }
}
