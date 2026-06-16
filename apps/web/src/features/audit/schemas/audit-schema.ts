import { AuditFilters } from '../types';

export function validateAuditFilters(data: AuditFilters): string[] {
    const errors: string[] = [];
    if (data.search && data.search.length > 200) {
        errors.push('Busca deve ter no máximo 200 caracteres');
    }
    return errors;
}
