import { createHmac, timingSafeEqual } from 'crypto';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { NegotiationsRepository } from '../infra/negotiations.repository';
import { UpdateRenegotiationTermUseCase } from './update-renegotiation-term.use-case';
import { TERM_STATUS } from '../domain/renegotiation-flow';

// Eventos de "todos assinaram": auto_close (fechou sozinho na última assinatura)
// e close (finalizado à mão). document_closed vem logo depois e seria repetido.
const EVENTOS_ASSINADO = ['auto_close', 'close'];
// Nome que a Cobrança usa no termo na Clicksign. A mesma conta tem contratos de
// venda, distratos e termos de confidencialidade, que não podem marcar termo.
const PREFIXO_TERMO = 'termo de confissao e renegociacao de divida';
const DOMINIO_INTERNO = '@tradestars.com.br';

export interface ClicksignWebhookBody {
  event?: { name?: string };
  document?: {
    key?: string;
    filename?: string;
    signers?: { email?: string | null; name?: string | null }[];
  };
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Clicksign assina o corpo bruto com HMAC SHA256 e manda "sha256=<hex>" no
// header Content-Hmac. O segredo sai no cadastro do webhook.
export function isValidClicksignHmac(rawBody: Buffer | undefined, header: string | undefined): boolean {
  const secret = process.env.CLICKSIGN_WEBHOOK_SECRET;
  if (!secret) throw new Error('Clicksign não configurada: defina CLICKSIGN_WEBHOOK_SECRET.');
  if (!rawBody || !header) return false;
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`);
  const received = Buffer.from(header.trim().toLowerCase());
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * Termo assinado na Clicksign marca o termo da negociação como OK, o mesmo que
 * o botão manual (e libera os boletos futuros se a entrada já foi paga). A
 * Cobrança segue criando e enviando o termo direto na Clicksign.
 *
 * Só marca quando acha exatamente uma negociação esperando termo; senão só
 * registra em log e a Cobrança marca à mão. Sempre responde 200 depois do HMAC
 * válido: a Clicksign reenvia em erro, e reenviar não mudaria a resposta.
 */
@Injectable()
export class HandleClicksignWebhookUseCase {
  private readonly logger = new Logger(HandleClicksignWebhookUseCase.name);

  constructor(
    private readonly negotiationsRepository: NegotiationsRepository,
    private readonly updateTerm: UpdateRenegotiationTermUseCase,
  ) {}

  async execute(rawBody: Buffer | undefined, hmac: string | undefined, body: ClicksignWebhookBody) {
    if (!isValidClicksignHmac(rawBody, hmac)) {
      throw new UnauthorizedException('Assinatura do webhook da Clicksign inválida.');
    }

    const evento = body.event?.name ?? '';
    const doc = body.document ?? {};
    const filename = doc.filename ?? '';
    if (!EVENTOS_ASSINADO.includes(evento) || !semAcento(filename).startsWith(PREFIXO_TERMO)) {
      return { received: true, ignored: true };
    }

    const alunos = (doc.signers ?? []).filter((s) => !String(s.email ?? '').toLowerCase().endsWith(DOMINIO_INTERNO));
    if (alunos.length > 1) {
      this.logger.warn(`Clicksign: termo ${doc.key} com ${alunos.length} signatários externos, nada marcado.`);
      return { received: true, ignored: true };
    }
    const email = alunos[0]?.email?.trim().toLowerCase() || null;
    // Nome do título ("Termo ... - NOME DO ALUNO (1).pdf") cobre aluno sem e-mail no cadastro.
    const nomeNoTitulo = filename.split(' - ').slice(1).join(' - ').replace(/\.pdf$/i, '').replace(/\s*\(\d+\)\s*$/, '').trim();
    const nome = alunos[0]?.name?.trim() || nomeNoTitulo || null;

    const ids = await this.negotiationsRepository.findAwaitingTermIds(email, nome);
    if (ids.length !== 1) {
      this.logger.warn(
        `Clicksign: termo ${doc.key} assinado, mas ${ids.length} negociação(ões) esperando termo para este aluno; marcar à mão.`,
      );
      return { received: true, matched: ids.length };
    }

    // Sem usuário: quem confirmou foi a Clicksign (termConfirmedById fica vazio).
    await this.updateTerm.execute(ids[0], { status: TERM_STATUS.OK }, null);
    this.logger.log(`Clicksign: termo ${doc.key} assinado, termo da negociação ${ids[0]} marcado OK.`);
    return { received: true, negotiationId: ids[0] };
  }
}
