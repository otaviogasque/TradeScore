export class AuditEntity {
    id: string;
    userId: string;
    userName: string;
    action: string;
    module: string;
    entityId?: string;
    details?: string;
    createdAt: Date;
}