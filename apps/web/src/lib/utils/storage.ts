// Persiste apenas o objeto user para inicializar o estado React entre reloads.
// Nenhum token de autenticação é armazenado aqui — toda a auth é via cookies HTTP-Only.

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
    }
};
