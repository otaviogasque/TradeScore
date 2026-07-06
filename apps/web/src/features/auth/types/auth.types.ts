export interface LoginRequest {
    email: string;
    password: string;
}

// O backend define tokens como cookies HTTP-Only.
// A resposta de login retorna apenas o objeto user — nenhum token no body.
export interface LoginResponse {
    user: AuthUser;
}

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    role: string;
    department?: string;
}
