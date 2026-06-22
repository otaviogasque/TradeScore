// Funções de sessão — usadas por useCurrentUser.ts e features/auth/hooks/useAuth.ts
// Todo o restante (fetch de dados, cache em memória, addActivityLog) foi migrado
// para os services de cada feature que chamam lib/api/client.ts → NestJS API.

export const getCurrentUser = () => {
    if (typeof window === 'undefined') return null;
    const user = localStorage.getItem('currentUser');
    return user ? JSON.parse(user) : null;
};

export const setCurrentUser = (user: any) => {
    if (typeof window !== 'undefined') {
        localStorage.setItem('currentUser', JSON.stringify(user));
    }
};

export const clearCurrentUser = () => {
    if (typeof window !== 'undefined') {
        localStorage.removeItem('currentUser');
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
    }
};
