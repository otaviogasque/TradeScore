export const canViewModule = (role: string, module: string): boolean => {
    const permissions: Record<string, string[]> = {
        admin: ['debtors', 'negotiations', 'payment_methods', 'users', 'audit'],
        gestor: ['debtors', 'negotiations', 'payment_methods', 'users'],
        operador: ['debtors', 'negotiations'],
    };
    return permissions[role]?.includes(module) || false;
};

export const canCreateInModule = (role: string, module: string): boolean => {
    const permissions: Record<string, string[]> = {
        admin: ['debtors', 'negotiations', 'payment_methods', 'users'],
        gestor: ['debtors', 'negotiations'],
        operador: ['negotiations'],
    };
    return permissions[role]?.includes(module) || false;
};

export const canEditInModule = (role: string, module: string): boolean => {
    const permissions: Record<string, string[]> = {
        admin: ['debtors', 'negotiations', 'payment_methods', 'users'],
        gestor: ['debtors', 'negotiations'],
        operador: [],
    };
    return permissions[role]?.includes(module) || false;
};

export const canDeleteInModule = (role: string, module: string): boolean => {
    const permissions: Record<string, string[]> = {
        admin: ['debtors', 'negotiations', 'payment_methods', 'users'],
        gestor: [],
        operador: [],
    };
    return permissions[role]?.includes(module) || false;
};

export const canExportFromModule = (role: string, module: string): boolean => {
    const permissions: Record<string, string[]> = {
        admin: ['debtors', 'negotiations'],
        gestor: ['debtors', 'negotiations'],
        operador: [],
    };
    return permissions[role]?.includes(module) || false;
};