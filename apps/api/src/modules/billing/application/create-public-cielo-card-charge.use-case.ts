import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { NegotiationsRepository } from '../../negotiations/infra/negotiations.repository';
import { CreateCieloCardChargeUseCase } from './create-cielo-card-charge.use-case';
import { verifyCheckoutLinkToken } from '../domain/checkout-link-token';
import { CieloCardDataDto } from '../presentation/create-cielo-card-charge.dto';

// Camada fina sobre CreateCieloCardChargeUseCase para o checkout público: verifica o
// token assinado (mesma autenticação da leitura pública), deriva o valor a cobrar do
// saldo já registrado na negociação (nunca de um valor enviado pelo cliente) e força
// parcela única — respeitando "cliente não escolhe valor/parcelamento". Delega toda a
// criação/idempotência/persistência ao use-case já existente, sem duplicar lógica.
@Injectable()
export class CreatePublicCieloCardChargeUseCase {
  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly createCieloCardChargeUseCase: CreateCieloCardChargeUseCase,
  ) {}

  async execute(negotiationId: string, token: string | undefined, card: CieloCardDataDto) {
    if (!verifyCheckoutLinkToken(negotiationId, token)) {
      throw new UnauthorizedException('Link de pagamento inválido ou expirado');
    }

    const negotiation = await this.negotiationsRepository.findById(negotiationId);
    if (!negotiation) {
      throw new NotFoundException(`Negociação com ID ${negotiationId} não encontrada`);
    }

    const charge = await this.createCieloCardChargeUseCase.execute({
      negotiationId,
      amount: Number(negotiation.proposedAmount),
      installments: 1,
      card,
    });

    // Resposta pública mínima — nunca o objeto interno completo (sem
    // externalChargeId/metadata/idempotencyKey), mesmo padrão de filtragem do
    // GetPublicCheckoutUseCase.
    return {
      id: charge.id,
      method: charge.method,
      status: charge.status,
      amount: charge.amount,
    };
  }
}
