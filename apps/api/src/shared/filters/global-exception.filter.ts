import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';

/**
 * Identifica a rejeição do body-parser por tamanho. Checa as três marcas que o
 * `raw-body` expõe — nome da classe, `type` e `status` — porque depender de
 * uma só quebra em atualização de dependência, e o sintoma seria voltar a
 * responder 500 sem ninguém notar.
 */
function ehCorpoGrandeDemais(exception: unknown): boolean {
  const e = exception as { name?: string; type?: string; status?: number; statusCode?: number };
  if (!e) return false;
  return (
    e.name === 'PayloadTooLargeError' ||
    e.type === 'entity.too.large' ||
    e.status === 413 ||
    e.statusCode === 413
  );
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    // O body-parser rejeita o corpo ANTES de qualquer pipe de validação, e a
    // exceção dele não é HttpException — caía no 500 genérico abaixo. Efeito
    // prático: quem tentava enviar um comprovante acima do limite recebia
    // "Erro interno do servidor" em vez da mensagem que o CreateReceiptDto já
    // tem escrita ("Arquivo muito grande"), que nunca era alcançada porque o
    // corpo não chegava ao DTO (medido em 21/09/2026: 11MB devolvia 500).
    if (ehCorpoGrandeDemais(exception)) {
      response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Arquivo ou requisição muito grande. Máximo permitido: 7.5MB por arquivo.',
        error: 'Payload Too Large',
      });
      return;
    }

    // Log full details server-side for debugging; never send internals to the client
    this.logger.error(
      'Unhandled exception',
      exception instanceof Error ? exception.stack : String(exception),
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Erro interno do servidor',
    });
  }
}
