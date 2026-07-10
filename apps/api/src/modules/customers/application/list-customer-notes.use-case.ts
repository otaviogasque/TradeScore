import { Injectable } from '@nestjs/common';
import { CustomersRepository } from '../infra/customers.repository';

@Injectable()
export class ListCustomerNotesUseCase {
  constructor(private readonly repo: CustomersRepository) {}

  execute(customerId: string) {
    return this.repo.findNotesByCustomer(customerId);
  }
}
