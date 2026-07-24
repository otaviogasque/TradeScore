import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { getFriendlyApiError } from '@/lib/utils/api-errors';

const API_URL = typeof window !== 'undefined' ? '/api' : (process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api');

// Mutex: bloqueia chamadas simultâneas ao /refresh (race condition em 401 concorrentes)
let _refreshPromise: Promise<boolean> | null = null;

const axiosInstance: AxiosInstance = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    headers: { 'Content-Type': 'application/json' },
});

const tryRefresh = (): Promise<boolean> => {
    if (_refreshPromise) return _refreshPromise;
    _refreshPromise = axiosInstance
        .post('/auth/refresh', {})
        .then(() => true)
        .catch(() => false)
        .finally(() => { _refreshPromise = null; });
    return _refreshPromise;
};

// Loading state for global interceptor (S4 — tracks in-flight requests)
let _pendingRequests = 0;
const onRequestStart = () => { _pendingRequests++; };
const onRequestEnd = () => { _pendingRequests = Math.max(0, _pendingRequests - 1); };
export const isLoading = () => _pendingRequests > 0;

axiosInstance.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    onRequestStart();
    return config;
});

axiosInstance.interceptors.response.use(
    (response: AxiosResponse) => {
        onRequestEnd();
        return response;
    },
    async (error) => {
        onRequestEnd();

        const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };
        const url = originalRequest?.url ?? '';
        const isAuthEndpoint = url.includes('/auth/refresh') || url.includes('/auth/session-login');

        if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
            originalRequest._retry = true;
            const refreshed = await tryRefresh();

            if (!refreshed) {
                if (typeof window !== 'undefined') {
                    localStorage.removeItem('currentUser');
                    window.location.href = '/login';
                }
                return Promise.reject(new Error('Sessão expirada'));
            }

            return axiosInstance(originalRequest);
        }

        // Traduz o erro da API (class-validator vem em inglês) para pt-BR antes
        // de propagar — assim qualquer toast/mensagem já chega em português.
        const message = error.response?.data
            ? getFriendlyApiError(error.response.data)
            : getFriendlyApiError(error.message);

        return Promise.reject(new Error(message));
    },
);

const unwrap = (response: AxiosResponse) => response.data ?? null;

export const api = {
    get: (path: string) =>
        axiosInstance.get(path).then(unwrap),

    post: (path: string, body: unknown) =>
        axiosInstance.post(path, body).then(unwrap),

    put: (path: string, body: unknown) =>
        axiosInstance.put(path, body).then(unwrap),

    patch: (path: string, body?: unknown) =>
        axiosInstance.patch(path, body ?? {}).then(unwrap),

    delete: (path: string) =>
        axiosInstance.delete(path).then(unwrap),

    postMultipart: (path: string, body: FormData) =>
        axiosInstance.post(path, body, {
            headers: { 'Content-Type': 'multipart/form-data' },
        }).then(unwrap),
};

export const clearTokens = () => {
    if (typeof window !== 'undefined') {
        localStorage.removeItem('currentUser');
    }
};
