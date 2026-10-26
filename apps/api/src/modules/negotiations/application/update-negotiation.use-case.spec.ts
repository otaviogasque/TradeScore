import { ValidationPipe } from '@nestjs/common';
import { UpdateNegotiationUseCase } from './update-negotiation.use-case';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateNegotiationDto } from '../presentation/update-negotiation.dto';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';
import { NegotiationApprovalService } from './negotiation-approval.service';

/**
 * VULN-007 (01/10/2026): status de negociação não era validado no servidor.
 * `status: "concluido"` no POST encerrava a dívida sem cobrança, e o PUT aceitava
 * qualquer status e qualquer valor.
 *
 * As recusas acontecem no ValidationPipe, então os testes usam ele com as MESMAS
 * opções de main.ts — testar só o caso de uso não pegaria a costura.
 */
const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const validar = (metatype: any, value: unknown) => pipe.transform(value, { type: 'body', metatype });

const CRIACAO_VALIDA = {
  customerId: '7d0b6a8e-3f0c-4b7a-9d1e-2c4f5a6b7c8d',
  installmentIds: ['1b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8'],
  proposedAmount: 1000,
};

describe('POST /negotiations — status na criação (VULN-007)', () => {
  it.each(['concluido', 'acordado', 'em_andamento', 'cancelado'])('recusa status "%s"', async (status) => {
    await expect(validar(CreateNegotiationDto, { ...CRIACAO_VALIDA, status })).rejects.toThrow();
  });

  // O front atual manda `pendente`; não pode quebrar durante o deploy.
  it('aceita "pendente" e aceita sem status', async () => {
    await expect(validar(CreateNegotiationDto, { ...CRIACAO_VALIDA, status: 'pendente' })).resolves.toBeDefined();
    await expect(validar(CreateNegotiationDto, CRIACAO_VALIDA)).resolves.toBeDefined();
  });

  it('vetor combinado do relatório (desconto 90% + concluido) é recusado', async () => {
    await expect(
      validar(CreateNegotiationDto, { ...CRIACAO_VALIDA, discountPercent: 90, status: 'concluido' }),
    ).rejects.toThrow();
  });
});

describe('PUT /negotiations/:id — o que a edição genérica aceita (VULN-007)', () => {
  it.each([
    ['status', { status: 'concluido' }],
    ['status', { status: 'acordado' }],
    ['proposedAmount', { proposedAmount: 1 }],
    ['originalAmount', { originalAmount: 1 }],
    ['discountPercent', { discountPercent: 90 }],
    ['discountAmount', { discountAmount: 900 }],
    ['amountRecovered', { amountRecovered: 1000 }],
    ['remainingBalance', { remainingBalance: 0 }],
  ])('recusa %s', async (_campo, corpo) => {
    await expect(validar(UpdateNegotiationDto, corpo)).rejects.toThrow();
  });

  it('aceita notas e parcelas planejadas', async () => {
    await expect(validar(UpdateNegotiationDto, { notes: 'ligar amanhã', plannedInstallments: 3 })).resolves.toBeDefined();
  });
});

describe('UpdateNegotiationUseCase', () => {
  let repo: { findById: jest.Mock; update: jest.Mock };
  let approval: { requestInstallmentsApproval: jest.Mock };
  let useCase: UpdateNegotiationUseCase;

  beforeEach(() => {
    repo = {
      findById: jest.fn().mockResolvedValue({ id: 'neg-1', status: 'PENDING' }),
      update: jest.fn().mockResolvedValue({ id: 'neg-1', status: 'PENDING' }),
    };
    approval = { requestInstallmentsApproval: jest.fn().mockResolvedValue({}) };
    useCase = new UpdateNegotiationUseCase(
      repo as unknown as NegotiationsRepository,
      approval as unknown as NegotiationApprovalService,
    );
  });

  it('grava só os campos permitidos, mesmo se chegar algo a mais', async () => {
    await useCase.execute('neg-1', { notes: 'x', status: 'COMPLETED', amountRecovered: 999 } as any);
    expect(repo.update).toHaveBeenCalledWith('neg-1', { notes: 'x' });
  });

  it('negociação inexistente: 404', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('neg-x', { notes: 'x' })).rejects.toThrow('não encontrada');
  });

  describe('parcelamento em 24x ou mais', () => {
    it('aumentar para 24x pede aprovação', async () => {
      repo.findById.mockResolvedValue({ id: 'neg-1', status: 'PENDING', plannedInstallments: 12, discountApprovalStatus: null, customer: { name: 'Ana' } });
      await useCase.execute('neg-1', { plannedInstallments: 24 });
      expect(approval.requestInstallmentsApproval).toHaveBeenCalledWith('neg-1', 24, 'Ana');
    });

    it('abaixo de 24x não pede aprovação', async () => {
      repo.findById.mockResolvedValue({ id: 'neg-1', status: 'PENDING', plannedInstallments: 12, discountApprovalStatus: null });
      await useCase.execute('neg-1', { plannedInstallments: 23 });
      expect(approval.requestInstallmentsApproval).not.toHaveBeenCalled();
    });

    it('já aprovada para 30x: reduzir ou manter não pede de novo', async () => {
      repo.findById.mockResolvedValue({ id: 'neg-1', status: 'PENDING', plannedInstallments: 30, discountApprovalStatus: 'APPROVED' });
      await useCase.execute('neg-1', { plannedInstallments: 30 });
      expect(approval.requestInstallmentsApproval).not.toHaveBeenCalled();
    });

    it('já aprovada para 30x: subir para 48x pede de novo', async () => {
      repo.findById.mockResolvedValue({ id: 'neg-1', status: 'PENDING', plannedInstallments: 30, discountApprovalStatus: 'APPROVED' });
      await useCase.execute('neg-1', { plannedInstallments: 48 });
      expect(approval.requestInstallmentsApproval).toHaveBeenCalledWith('neg-1', 48, undefined);
    });
  });
});
