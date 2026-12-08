import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { CustomersRepository } from '../../customers/infra/customers.repository';
import { assertCustomerNotBlacklisted } from '../../customers/domain/blacklist-rules';
import { FinancialTitlesRepository } from '../../financial-titles/infra/financial-titles.repository';
import { SettingsRepository } from '../../settings/infra/settings.repository';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { CampaignsRepository } from '../../campaigns/infra/campaigns.repository';
import { isCampaignApplicable } from '../../campaigns/domain/campaign-rules';
import { CreateNegotiationDto } from '../presentation/create-negotiation.dto';
import { toNegotiationResponse } from '../domain/negotiations.entity';
import { toSettingsMap } from '../../settings/domain/settings.entity';
import {
  calculateDiscount,
  requiresInstallmentsApproval,
  validateInstallments,
  validateProposedAmount,
} from '../domain/negotiation-rules';
import { resolveMaxDiscountPercent, resolveMaxProposedPercent } from '../domain/discount-approval-config';
import { platformOfPaymentMethod } from '../../financial-titles/domain/collection-platform';
import { notifyApprovers } from './negotiation-approval.service';

const OPEN_INSTALLMENT_STATUSES = ['PENDING', 'OVERDUE'];

@Injectable()
export class CreateNegotiationsUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly customersRepository: CustomersRepository,
    private readonly financialTitlesRepository: FinancialTitlesRepository,
    private readonly settingsRepository: SettingsRepository,
    private readonly notificationsService: NotificationsService,
    private readonly campaignsRepository: CampaignsRepository,
  ) {}

  async execute(dto: CreateNegotiationDto, createdById: string, userRole: string) {
    const customer = await this.customersRepository.findById(dto.customerId);
    if (!customer) {
      throw new NotFoundException(`Cliente com ID ${dto.customerId} não encontrado`);
    }
    assertCustomerNotBlacklisted(customer, 'registrar negociação');

    if (userRole === 'OPERATOR') {
      const active = await this.negotiationsRepository.findActiveByCustomer(dto.customerId) as any;
      if (active && active.createdById !== createdById) {
        throw new ConflictException(
          `Este cliente já está em negociação com ${active.createdBy?.name ?? 'outro operador'}`,
        );
      }
    }

    const installments = await this.financialTitlesRepository.findInstallmentsByIds(dto.installmentIds);

    const foundIds = new Set(installments.map((i) => i.id));
    const missingIds = dto.installmentIds.filter((id) => !foundIds.has(id));
    if (missingIds.length > 0) {
      throw new ConflictException(`Parcelas não encontradas: ${missingIds.join(', ')}`);
    }

    const fromOtherCustomer = installments.filter((i) => (i as any).financialTitle.customerId !== dto.customerId);
    if (fromOtherCustomer.length > 0) {
      throw new ConflictException(
        `Parcelas não pertencem ao cliente informado: ${fromOtherCustomer.map((i) => i.id).join(', ')}`,
      );
    }

    // Dívida de plataforma (Provi, TMB, Hotmart) não é da TradeStars: quem cobra é
    // a plataforma. A tela já não oferece essas parcelas; isto vale para a API
    // chamada direto. Ver financial-titles/domain/collection-platform.ts.
    const deplataforma = installments
      .map((i) => ({ id: i.id, plataforma: platformOfPaymentMethod((i as any).financialTitle?.paymentMethod) }))
      .filter((i) => i.plataforma);
    if (deplataforma.length > 0) {
      const nomes = [...new Set(deplataforma.map((i) => i.plataforma))].join(', ');
      throw new ConflictException(
        `Parcelas cobradas pela ${nomes} não podem ser negociadas pela TradeStars: ${deplataforma.map((i) => i.id).join(', ')}`,
      );
    }

    const notOpen = installments.filter((i) => !OPEN_INSTALLMENT_STATUSES.includes(i.status));
    if (notOpen.length > 0) {
      throw new ConflictException(
        `Parcelas já quitadas ou em negociação não podem ser selecionadas: ${notOpen.map((i) => i.id).join(', ')}`,
      );
    }

    const alreadyCovered = await this.negotiationsRepository.findActiveNegotiationInstallmentIds(dto.installmentIds);
    if (alreadyCovered.length > 0) {
      throw new ConflictException(`Parcelas já cobertas por outra negociação ativa: ${alreadyCovered.join(', ')}`);
    }

    // originalAmount recalculado aqui (mesma soma que createWithInstallments faz)
    // porque a decisão de exigir aprovação não pode confiar no discountPercent
    // que o cliente mandou — só no valor real das parcelas selecionadas.
    const originalAmount = installments.reduce((sum, i) => sum + Number(i.amount), 0);

    // Mesmas regras que a UI já aplica (NegotiationForm) — replicadas aqui porque
    // a API pode ser chamada diretamente, sem passar pela validação do front.
    const plannedInstallments = dto.plannedInstallments ?? 1;
    // Lidas uma vez: teto do valor proposto e, sem campanha, teto do desconto.
    const settingsMap = toSettingsMap(await this.settingsRepository.findAll());
    const validationErrors = [
      ...validateProposedAmount(originalAmount, dto.proposedAmount, resolveMaxProposedPercent(settingsMap)),
      ...validateInstallments(plannedInstallments, dto.proposedAmount),
    ];
    if (validationErrors.length > 0) {
      throw new BadRequestException(validationErrors.join('; '));
    }

    // Desconto gravado = o calculado aqui, nunca o enviado (VULN-006). O cliente
    // mandava `discountPercent: 90` com o valor cheio: a aprovação, que já usava
    // este cálculo, não disparava, mas a negociação ficava registrada com 90% —
    // relatório, BigQuery e quem lesse o registro viam um desconto que não existiu.
    const { discountPercent, discountAmount } = calculateDiscount(originalAmount, dto.proposedAmount);

    // Campanha com condição especial: quando informada e válida (dentro do
    // período, ativa), seu teto substitui o global de Settings — uma campanha
    // inválida/expirada/inexistente é erro explícito, não fallback silencioso,
    // pra não aprovar automaticamente um desconto achando que uma campanha
    // valeu quando na verdade já tinha expirado.
    let maxDiscountPercent: number;
    if (dto.campaignId) {
      const campaign = await this.campaignsRepository.findById(dto.campaignId);
      if (!campaign || !isCampaignApplicable(campaign)) {
        throw new BadRequestException('Campanha inválida, expirada ou desativada');
      }
      maxDiscountPercent = Number(campaign.maxDiscountPercent);
    } else {
      maxDiscountPercent = resolveMaxDiscountPercent(settingsMap);
    }
    const discountNeedsApproval = discountPercent > maxDiscountPercent;
    // 24x ou mais pode ser salvo, mas passa pela mesma aprovação do desconto.
    const installmentsNeedApproval = requiresInstallmentsApproval(plannedInstallments);
    const needsApproval = discountNeedsApproval || installmentsNeedApproval;

    const negotiation = await this.negotiationsRepository.createWithInstallments(
      {
        customerId: dto.customerId,
        createdById,
        // Nunca o que o cliente mandou (VULN-007 — ver CreateNegotiationDto.status).
        status: 'PENDING',
        proposedAmount: dto.proposedAmount,
        discountAmount,
        discountPercent,
        plannedInstallments,
        notes: dto.notes,
        discountApprovalStatus: needsApproval ? 'PENDING' : undefined,
        campaignId: dto.campaignId,
      },
      installments.map((i) => ({ id: i.id, amount: i.amount, financialTitleId: i.financialTitleId })),
    );

    if (needsApproval) {
      const motivos: string[] = [];
      if (discountNeedsApproval) motivos.push(`desconto de ${discountPercent.toFixed(2)}% acima do limite de ${maxDiscountPercent}%`);
      if (installmentsNeedApproval) motivos.push(`parcelamento em ${plannedInstallments}x`);
      const title = discountNeedsApproval && !installmentsNeedApproval
        ? 'Desconto acima do limite aguardando aprovação'
        : 'Negociação aguardando aprovação';
      notifyApprovers(this.notificationsService, title, `${customer.name}: ${motivos.join(' e ')}.`);
    }

    return toNegotiationResponse(negotiation);
  }
}
