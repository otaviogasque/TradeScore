export interface CreateNotificationSchema {
    userId: string;
    type: string;
    title: string;
    message: string;
}

export const NOTIFICATION_TYPES = ['info', 'warning', 'success', 'error'] as const;
export type NotificationType = typeof NOTIFICATION_TYPES[number];

export const validateCreateNotificationSchema = (data: CreateNotificationSchema): string[] => {
    const errors: string[] = [];
    if (!data.userId) errors.push('Usuário é obrigatório');
    if (!data.type) errors.push('Tipo é obrigatório');
    if (!data.title || data.title.trim().length === 0) errors.push('Título é obrigatório');
    if (!data.message || data.message.trim().length === 0) errors.push('Mensagem é obrigatória');
    return errors;
};
