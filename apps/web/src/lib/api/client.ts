const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

const getAccessToken = () => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('accessToken');
};

const getRefreshToken = () => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('refreshToken');
};

const setTokens = (accessToken: string, refreshToken: string) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    // Cookie lido pelo middleware (Edge Runtime não acessa localStorage)
    // max-age=604800 (7d) para sobreviver aos refreshes automáticos do access token (15min)
    document.cookie = `access_token=${accessToken}; path=/; max-age=604800; SameSite=Lax`;
};

const clearTokens = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('currentUser');
    document.cookie = 'access_token=; path=/; max-age=0; SameSite=Lax';
};

const refreshAccessToken = async (): Promise<string | null> => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return null;

    try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
        });

        if (!res.ok) {
            clearTokens();
            window.location.href = '/login';
            return null;
        }

        const data = await res.json();
        setTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
    } catch {
        clearTokens();
        return null;
    }
};

const fetchWithAuth = async (path: string, options: RequestInit = {}): Promise<any> => {
    let token = getAccessToken();

    const makeRequest = async (accessToken: string | null) => {
        return fetch(`${API_URL}${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                ...options.headers,
            },
        });
    };

    let res = await makeRequest(token);

    if (res.status === 401) {
        token = await refreshAccessToken();
        if (!token) throw new Error('Sessão expirada');
        res = await makeRequest(token);
    }

    if (!res.ok) throw new Error(await res.text());
    if (res.status === 204 || res.headers.get('content-length') === '0') return null;
    return res.json();
};

export const api = {
    get: (path: string) => fetchWithAuth(path),
    post: (path: string, body: unknown) => fetchWithAuth(path, {
        method: 'POST',
        body: JSON.stringify(body),
    }),
    put: (path: string, body: unknown) => fetchWithAuth(path, {
        method: 'PUT',
        body: JSON.stringify(body),
    }),
    patch: (path: string, body?: unknown) => fetchWithAuth(path, {
        method: 'PATCH',
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
    delete: (path: string) => fetchWithAuth(path, { method: 'DELETE' }),
};

export { setTokens, clearTokens };
