import { ReviewNegotiationDiscountApprovalUseCase } from './review-negotiation-discount-approval.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { NotificationsRepository } from '../../notifications/infra/notifications.repository';
import { EnqueueNegotiationStatusUseCase } from '../../bigquery-writeback/application/enqueue-negotiation-status.use-case';
import { InvalidOperationException, ResourceNotFoundException } from '../../../shared/exceptions/app.exceptions';

describe('ReviewNegotiationDiscountApprovalUseCase', () => {
  let repo: { findById: jest.Mock; update: jest.Mock };
  let notifications: { create: jest.Mock };
  let enqueue: { execute: jest.Mock };
  let useCase: ReviewNegotiationDiscountApprovalUseCase;

  beforeEach(() => {
    repo = { findById: jest.fn(), update: jest.fn().mockResolvedValue({ id: 'neg-1', status: 'IN_PROGRESS' }) };
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    enqueue = { execute: jest.fn().mockResolvedValue(undefined) };
    useCase = new ReviewNegotiationDiscountApprovalUseCase(
      repo as unknown as NegotiationsRepository,
      notifications as unknown as NotificationsRepository,
      enqueue as unknown as EnqueueNegotiationStatusUseCase,
    );
  });

  /**
   * `discount_approval_status` e uma das colunas devolvidas ao BigQuery, mas
   * nada a atualizava: ficava PENDING la mesmo depois da decisao (23/09/2026).
   */
  it.each(['approved', 'rejected'] as const)('devolve a decisao %s ao BigQuery', async (decision) => {
    repo.findById.mockResolvedValue({ id: 'neg-1', discountApprovalStatus: 'PENDING', createdById: 'op-1', customer: { name: 'Maria' } });

    await useCase.execute('neg-1', { decision } as any, 'gestor-1');

    expect(repo.update).toHaveBeenCalledWith('neg-1', expect.objectContaining({
      discountApprovalStatus: decision === 'approved' ? 'APPROVED' : 'REJECTED',
      discountApprovedById: 'gestor-1',
    }));
    expect(enqueue.execute).toHaveBeenCalledWith('neg-1');
  });

  it('nao devolve nada quando nao ha aprovacao pendente', async () => {
    repo.findById.mockResolvedValue({ id: 'neg-1', discountApprovalStatus: 'APPROVED' });

    await expect(useCase.execute('neg-1', { decision: 'approved' } as any, 'g')).rejects.toThrow(InvalidOperationException);
    expect(repo.update).not.toHaveBeenCalled();
    expect(enqueue.execute).not.toHaveBeenCalled();
  });

  it('nao devolve nada quando a negociacao nao existe', async () => {
    repo.findById.mockResolvedValue(null);

    await expect(useCase.execute('x', { decision: 'approved' } as any, 'g')).rejects.toThrow(ResourceNotFoundException);
    expect(enqueue.execute).not.toHaveBeenCalled();
  });
});
