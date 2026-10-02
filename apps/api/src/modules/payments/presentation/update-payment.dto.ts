import { IsIn, IsOptional, IsString } from 'class-validator';

/**
 * PUT /payments/:id serve a UMA coisa: confirmar que um link legado foi pago.
 *
 * Até 02/10/2026 aceitava nome, URL, valor, forma de pagamento, validade, status
 * e data de pagamento livres. Um gestor marcava "pago" sem comprovante nenhum e
 * podia trocar a URL do link — inclusive por uma de phishing, que a tela de
 * cobranças oferece para copiar e mandar ao aluno. Nenhuma tela usava esses
 * campos; a única chamada é o "confirmar pagamento" da tela de pagamentos do mês.
 *
 * Com forbidNonWhitelisted, mandar qualquer outro campo é 400.
 */
export class UpdatePaymentDto {
  @IsString()
  @IsIn(['pago'], { message: 'Só é possível confirmar o pagamento do link (status "pago")' })
  status: string;

  // Aceito para o front antigo não levar 400 durante o deploy, e IGNORADO: a data
  // do pagamento é a do servidor, no momento da confirmação.
  @IsOptional()
  @IsString()
  paidAt?: string;
}
