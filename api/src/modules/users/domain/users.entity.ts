export class UserEntity {
    id: string;
    name: string;
    email: string;
    password: string;
    role: string;
    department?: string;
    ddi?: string;
    phone?: string;
    createdAt: Date;
    updatedAt: Date;
}