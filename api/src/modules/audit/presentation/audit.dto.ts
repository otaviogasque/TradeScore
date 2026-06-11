export class CreateAuditDto {
    userId: string;
    userName: string;
    action: string;
    module: string;
    entityId?: string;
    details?: string;
}