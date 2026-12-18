import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const BASE_URL = 'https://api.pipedrive.com';

// Etapa "Suporte Ok" de cada funil (pipeline_id → stage_id). Mesmo mapa do
// workflow n8n "Bloquear acessos dos adicionais", lido do Pipedrive em 06/11/2026.
// shortcut: mapa fixo, funil novo no Pipedrive precisa de linha aqui (deal de
// funil fora do mapa é ignorado e só registrado em log).
export const SUPORTE_OK_POR_FUNIL: Record<number, number> = {
  105: 868, // Lab
  90: 738, // Membros 3.0 A
  89: 727, // Membros 3.0 S
  103: 848, // Aldeia
  104: 858, // Aldeia Presencial
  119: 1008, // Membros 4.0
  118: 1014, // Membros 4.0 - 3 Anos
};

export type RenegotiationPipedriveEvent = 'acordado' | 'concluido';

interface Deal {
  id: number;
  pipeline_id: number;
  stage_id: number;
  add_time: string;
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Quando a renegociação recebe o primeiro pagamento, anota no deal do aluno no
// Pipedrive e move o deal para "Suporte Ok". Best-effort: sem PIPEDRIVE_API_TOKEN
// não faz nada (Pipedrive não tem sandbox), e erro só vai para o log.
@Injectable()
export class PipedriveRenegotiationService {
  private readonly logger = new Logger(PipedriveRenegotiationService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onFirstPayment(negotiationId: string, event: RenegotiationPipedriveEvent): Promise<void> {
    const token = process.env.PIPEDRIVE_API_TOKEN;
    if (!token) return;

    try {
      await this.sync(token, negotiationId, event);
    } catch (error: any) {
      this.logger.error(`Pipedrive: falha na negociação ${negotiationId}: ${error?.message ?? error}`);
    }
  }

  private async sync(token: string, negotiationId: string, event: RenegotiationPipedriveEvent): Promise<void> {
    const negotiation = await this.prisma.negotiation.findUnique({
      where: { id: negotiationId },
      select: { amountRecovered: true, proposedAmount: true, customer: { select: { email: true } } },
    });
    const email = negotiation?.customer.email?.trim().toLowerCase();
    if (!negotiation || !email) {
      this.logger.warn(`Pipedrive: negociação ${negotiationId} sem e-mail do aluno, nada feito.`);
      return;
    }

    const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
      const response = await fetch(`${BASE_URL}${path}`, {
        method,
        headers: { 'x-api-token': token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`${method} ${path.split('?')[0]} respondeu ${response.status}`);
      return (await response.json()) as T;
    };

    const persons = await call<{ data?: { items?: { item: { id: number } }[] } }>(
      'GET',
      `/v1/persons/search?fields=email&exact_match=true&limit=20&term=${encodeURIComponent(email)}`,
    );
    const personIds = [...new Set((persons.data?.items ?? []).map((i) => i.item.id))];

    const deals: Deal[] = [];
    for (const personId of personIds) {
      const page = await call<{ data?: Deal[] }>('GET', `/api/v2/deals?limit=100&person_id=${personId}`);
      deals.push(...(page.data ?? []));
    }
    // Deal mais recente (criação) entre os funis que têm "Suporte Ok".
    const deal = deals
      .filter((d) => SUPORTE_OK_POR_FUNIL[d.pipeline_id])
      .sort((a, b) => String(b.add_time).localeCompare(String(a.add_time)))[0];
    if (!deal) {
      this.logger.warn(`Pipedrive: nenhum deal nos funis mapeados para ${email} (negociação ${negotiationId}).`);
      return;
    }

    // Idempotente: a nota leva o id da negociação, e se já existe não repete nada.
    const marker = `Negociação ${negotiationId}`;
    const notes = await call<{ data?: { content?: string }[] | null }>('GET', `/v1/notes?limit=100&deal_id=${deal.id}`);
    if ((notes.data ?? []).some((n) => String(n.content ?? '').includes(marker))) return;

    // Move antes de anotar: se a nota falhar, a próxima tentativa ainda move e anota.
    const destino = SUPORTE_OK_POR_FUNIL[deal.pipeline_id];
    if (deal.stage_id !== destino) {
      await call('PATCH', `/api/v2/deals/${deal.id}`, { stage_id: destino });
    }

    const recebido = brl(Number(negotiation.amountRecovered ?? 0));
    const total = brl(Number(negotiation.proposedAmount));
    const data = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const titulo = event === 'acordado' ? 'Renegociado, primeira parcela paga' : 'Renegociado e quitado';
    await call('POST', '/v1/notes', {
      deal_id: deal.id,
      content: `[TradeScore] ${titulo} em ${data}: ${recebido} recebido de ${total}. ${marker}.`,
    });
  }
}
