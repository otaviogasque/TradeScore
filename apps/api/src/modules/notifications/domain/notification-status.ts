export enum NotificationType {
  INFO = 'info',
  WARNING = 'warning',
  SUCCESS = 'success',
  ERROR = 'error',
}

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  [NotificationType.INFO]: 'Informação',
  [NotificationType.WARNING]: 'Aviso',
  [NotificationType.SUCCESS]: 'Sucesso',
  [NotificationType.ERROR]: 'Erro',
};
