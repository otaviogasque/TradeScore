const API_URL = typeof window !== 'undefined' ? '/api' : (process.env.NEXT_PUBLIC_API_URL || 'https://trade-score-api.vercel.app/api');

// Mutex: bloqueia chamadas simultâneas ao /refresh (race condition em 401 concorrentes)
let _refreshPromise: Promise<boolean> | null = null;

const tryRefresh = (): Promise<boolean> => {
    if (_refreshPromise) return _refreshPromise;
    _refreshPromise = (async () => {
        try {
            const res = await fetch(`${API_URL}/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({}),
            });
            return res.ok;
        } catch {
            return false;
        }
    })().finally(() => { _refreshPromise = null; });
    return _refreshPromise;
};

const fetchWithAuth = async (path: string, options: RequestInit = {}, skipContentType = false): Promise<any> => {
    const baseHeaders: Record<string, string> = skipContentType ? {} : { 'Content-Type': 'application/json' };

    const makeRequest = () =>
        fetch(`${API_URL}${path}`, {
            ...options,
            // credentials: 'include' envia os cookies HTTP-Only automaticamente em todas as requisições
            credentials: 'include',
            headers: { ...baseHeaders, ...options.headers },
        });

    let res = await makeRequest();

    if (res.status === 401) {
        const refreshed = await tryRefresh();
        if (!refreshed) {
            if (typeof window !== 'undefined') {
                localStorage.removeItem('currentUser');
                window.location.href = '/login';
            }
            throw new Error('Sessão expirada');
        }
        res = await makeRequest();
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

// Limpa o estado local do usuário (não revoga cookies — isso é feito pelo backend no /logout)
export const clearTokens = () => {
    if (typeof window !== 'undefined') {
        localStorage.removeItem('currentUser');
    }
};
