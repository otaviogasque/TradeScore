import { NotFoundException } from '@nestjs/common';
import { MarkNotificationReadUseCase } from './mark-notification-read.use-case';
import { NotificationsRepository } from '../infra/notifications.repository';

describe('MarkNotificationReadUseCase', () => {
  let repo: Partial<NotificationsRepository>;
  let useCase: MarkNotificationReadUseCase;

  beforeEach(() => {
    repo = { markAsRead: jest.fn(), markAllAsRead: jest.fn() };
    useCase = new MarkNotificationReadUseCase(repo as NotificationsRepository);
  });

  it('marca como lida quando a notificação pertence ao usuário', async () => {
    (repo.markAsRead as jest.Mock).mockResolvedValue(true);

    await useCase.markOne('notif-1', 'usr-1');

    expect(repo.markAsRead).toHaveBeenCalledWith('notif-1', 'usr-1');
  });

  it('lança NotFoundException quando o usuário tenta marcar como lida notificação de outro usuário (IDOR)', async () => {
    (repo.markAsRead as jest.Mock).mockResolvedValue(false);

    await expect(useCase.markOne('notif-1', 'usr-1')).rejects.toThrow(NotFoundException);
  });

  it('lança NotFoundException quando a notificação não existe', async () => {
    (repo.markAsRead as jest.Mock).mockResolvedValue(false);

    await expect(useCase.markOne('notif-inexistente', 'usr-1')).rejects.toThrow(NotFoundException);
  });
});
