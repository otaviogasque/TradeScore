import { getUsers } from '@/lib/utils/storage';

export const getManagers = () => {
    const users = getUsers();
    return users.filter((u: any) => u.role === 'admin' || u.role === 'gestor');
};

export const getManagerName = (id: string): string => {
    const users = getUsers();
    const user = users.find((u: any) => u.id === id);
    return user?.name || 'Desconhecido';
};
