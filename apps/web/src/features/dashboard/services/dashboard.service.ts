import { customersService } from '@/features/customers/services/customers.service';
import { negotiationsService } from '@/features/negotiations/services/negotiations.service';
import { Customer } from '@/features/customers/types/customer.types';
import { Negotiation } from '@/features/negotiations/types/negotiation.types';

export const dashboardService = {
    getCustomers: (): Promise<Customer[]> => customersService.list({ limit: 1000 }) as Promise<Customer[]>,
    getNegotiations: async (): Promise<Negotiation[]> => {
        const res = await negotiationsService.list();
        return Array.isArray(res) ? res : (res as any)?.data ?? [];
    },
};
