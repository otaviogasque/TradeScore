import { useState } from 'react';
import { User } from '@/types';
import { usersService } from '@/features/users/services/users.service';
import { setUsers } from '@/lib/utils/storage';

export function useUsers() {
    const [users, setUsersState] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const fetchUsers = async () => {
        setIsLoading(true);
        try {
            const data = await usersService.list();
            setUsersState(data);
            setUsers(data);
        } catch {
            // silently fail — keep empty state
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

    return { users, isLoading, fetchUsers, createUser, updateUser };
}

