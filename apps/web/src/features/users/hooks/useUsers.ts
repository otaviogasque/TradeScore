import { useState, useEffect } from 'react';
import { User } from '@/types';
import { usersService } from '@/features/users/services/users.service';
import { getUsers, setUsers } from '@/utils/storage';

export function useUsers() {
    const [users, setUsersState] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const loadFromStorage = () => {
        setUsersState(getUsers());
    };

    const fetchUsers = async () => {
        setIsLoading(true);
        try {
            const data = await usersService.list();
            setUsersState(data);
            setUsers(data);
        } catch {
            loadFromStorage();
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

    useEffect(() => {
        loadFromStorage();
    }, []);

    return { users, isLoading, fetchUsers, createUser, updateUser };
}