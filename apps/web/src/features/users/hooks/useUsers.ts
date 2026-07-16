import { useState } from 'react';
import { User } from '@/types';
import { usersService } from '@/features/users/services/users.service';

export function useUsers() {
    const [users, setUsersState] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchUsers = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await usersService.listAll();
            setUsersState(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar usuários');
        } finally {
            setIsLoading(false);
        }
    };

    const createUser = async (data: any) => {
        const newUser = await usersService.create(data);
        await fetchUsers();
        return newUser;
    };

    const updateUser = async (id: string, data: any) => {
        const updated = await usersService.update(id, data);
        await fetchUsers();
        return updated;
    };

    return { users, isLoading, error, fetchUsers, createUser, updateUser };
}

