import { api } from '@/lib/api/client';

// Funções síncronas (retornam cache local ou array vazio)
const cache: Record<string, any[]> = {
    debtors: [],
    negotiations: [],
    users: [],
    payments: [],
    receipts: [],
    notifications: [],
};

// Debtors
export const getDebtors = (): any[] => cache.debtors;
export const setDebtors = (data: any[]) => { cache.debtors = data; };
export const fetchDebtors = () => api.get('/debtors').then(data => { cache.debtors = data; return data; });

// Negotiations
export const getNegotiations = (): any[] => cache.negotiations;
export const setNegotiations = (data: any[]) => { cache.negotiations = data; };
export const fetchNegotiations = () => api.get('/negotiations').then(data => { cache.negotiations = data; return data; });

// Users
export const getUsers = (): any[] => cache.users;
export const setUsers = (data: any[]) => { cache.users = data; };
export const fetchUsers = () => api.get('/users').then(data => { cache.users = data; return data; });

// Payment Links
export const getPaymentLinks = (): any[] => cache.payments;
export const setPaymentLinks = (data: any[]) => { cache.payments = data; };
export const fetchPaymentLinks = () => api.get('/payments').then(data => { cache.payments = data; return data; });

// Receipts
export const getReceipts = (): any[] => cache.receipts;
export const setReceipts = (data: any[]) => { cache.receipts = data; };
export const fetchReceipts = () => api.get('/receipts').then(data => { cache.receipts = data; return data; });

// Notifications
export const getNotifications = (): any[] => cache.notifications;
export const setNotifications = (data: any[]) => { cache.notifications = data; };
export const fetchNotifications = (unread?: boolean) =>
    api.get(`/notifications${unread ? '?unread=true' : ''}`).then(data => { cache.notifications = data; return data; });

// Activity Log
export const addActivityLog = (data: any) => api.post('/audit', data);

// Commission Rates
export const getCommissionRates = (): any => {
    if (typeof window === 'undefined') return {};
    const data = localStorage.getItem('commissionRates');
    return data ? JSON.parse(data) : {};
};

export const setCommissionRates = (data: any) => {
    if (typeof window !== 'undefined') {
        localStorage.setItem('commissionRates', JSON.stringify(data));
    }
};

export const getUserCommissionRate = (userId: string) => {
    const rates = getCommissionRates();
    return rates[userId] || null;
};

export const setUserCommissionRate = (userId: string, rate: any) => {
    const rates = getCommissionRates();
    rates[userId] = rate;
    setCommissionRates(rates);
};

// Auth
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
// Payment Methods
export const getPaymentMethods = (): any[] => {
    if (typeof window === 'undefined') return [];
    const data = localStorage.getItem('paymentMethods');
    return data ? JSON.parse(data) : [];
};

export const setPaymentMethods = (data: any[]) => {
    if (typeof window !== 'undefined') {
        localStorage.setItem('paymentMethods', JSON.stringify(data));
    }
};