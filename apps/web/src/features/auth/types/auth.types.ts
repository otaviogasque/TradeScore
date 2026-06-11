export interface LoginRequest {
    email: string;
    password: string;
}

export interface LoginResponse {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
}

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    role: string;
    department?: string;
}

export interface RefreshTokenRequest {
    refreshToken: string;
}