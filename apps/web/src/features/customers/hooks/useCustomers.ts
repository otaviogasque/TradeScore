import { useState } from 'react';
import { Customer } from '@/features/customers/types/customer.types';
import { User } from '@/features/users/types/user.types';
import { customersService } from '@/features/customers/services/customers.service';
import { usersService } from '@/features/users/services/users.service';

export function useCustomers() {
    const [customers, setCustomersState] = useState<Customer[]>([]);
    const [sellers, setSellers] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadData = async () => {
        setIsLoading(true);
        const [customerResult, userResult] = await Promise.allSettled([
            customersService.list({ all: true }),
            usersService.listAll(),
        ]);
        if (customerResult.status === 'fulfilled') setCustomersState(customerResult.value);
        else setError('Erro ao carregar dados');
        if (userResult.status === 'fulfilled') setSellers(userResult.value);
        setIsLoading(false);
    };

    const refreshCustomers = async () => {
        try {
            const data = await customersService.list({ all: true });
            setCustomersState(data);
        } catch {
            setError('Erro ao atualizar lista');
        }
    };

    const createCustomer = async (data: any) => {
        const newCustomer = await customersService.create(data);
        await refreshCustomers();
        return newCustomer;
    };

    const updateCustomer = async (id: string, data: any) => {
        const updated = await customersService.update(id, data);
        await refreshCustomers();
        return updated;
    };

    return { customers, sellers, isLoading, error, loadData, refreshCustomers, createCustomer, updateCustomer };
}
