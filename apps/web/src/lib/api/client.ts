const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api';

// Access token mantido apenas em memória — não persiste no localStorage (mitiga XSS)
// Em page reload o primeiro request 401 dispara refreshAccessToken automaticamente
let _inMemoryAccessToken: string | null = null;

const getAccessToken = () => _inMemoryAccessToken;

const getRefreshToken = () => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('refreshToken');
};

const setTokens = (accessToken: string, refreshToken: string) => {
    _inMemoryAccessToken = accessToken;
    // Refresh token persiste para manter sessão entre reloads
    localStorage.setItem('refreshToken', refreshToken);
    // Cookie lido pelo proxy/middleware (Edge Runtime não acessa localStorage nem variáveis de módulo)
    document.cookie = `access_token=${accessToken}; path=/; max-age=604800`;
};

const clearTokens = () => {
    _inMemoryAccessToken = null;
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('currentUser');
    document.cookie = 'access_token=; path=/; max-age=0';
};

// Mutex: prevents multiple simultaneous refresh calls (race condition on concurrent 401s)
let _refreshPromise: Promise<string | null> | null = null;

const refreshAccessToken = (): Promise<string | null> => {
    if (_refreshPromise) return _refreshPromise;

    _refreshPromise = (async () => {
        const refreshToken = getRefreshToken();
        if (!refreshToken) return null;

        try {
            const res = await fetch(`${API_URL}/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // credentials: 'include' garante que o session cookie também seja enviado
                credentials: 'include',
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
            // Network error (not an invalid token) — don't log out, let the caller surface the error
            return null;
        }
    })().finally(() => {
        _refreshPromise = null;
    });

    return _refreshPromise;
};

const fetchWithAuth = async (path: string, options: RequestInit = {}, skipContentType = false): Promise<any> => {
    let token = getAccessToken();

    const makeRequest = async (accessToken: string | null) => {
        const baseHeaders: Record<string, string> = skipContentType ? {} : { 'Content-Type': 'application/json' };
        if (accessToken) baseHeaders['Authorization'] = `Bearer ${accessToken}`;
        return fetch(`${API_URL}${path}`, {
            ...options,
            // credentials: 'include' envia o session cookie HTTP-Only em todas as requisições.
            // Necessário para autenticação via Firebase Session Cookies.
            credentials: 'include',
            headers: { ...baseHeaders, ...options.headers },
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
    postMultipart: (path: string, body: FormData) => fetchWithAuth(path, { method: 'POST', body }, true),
};

export { setTokens, clearTokens };
