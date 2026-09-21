import { BadRequestException, ForbiddenException, HttpStatus } from '@nestjs/common';
import { GlobalExceptionFilter } from './global-exception.filter';

function hostFalso() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as any;
  return { host, status, json };
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  let logger: jest.SpyInstance;

  beforeEach(() => {
    filter = new GlobalExceptionFilter();
    logger = jest
      .spyOn((filter as unknown as { logger: { error: jest.Mock } }).logger, 'error')
      .mockImplementation(() => undefined);
  });

  it('repassa HttpException com o status e o corpo dela', () => {
    const { host, status, json } = hostFalso();

    filter.catch(new ForbiddenException('Acesso negado: permissão insuficiente'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Acesso negado: permissão insuficiente' }),
    );
  });

  it('preserva o array de mensagens do ValidationPipe', () => {
    const { host, json } = hostFalso();

    filter.catch(new BadRequestException(['campo obrigatório']), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: ['campo obrigatório'] }),
    );
  });

  // Regressão: o body-parser rejeita o corpo antes de qualquer validação e a
  // exceção dele NÃO é HttpException — caía no 500 genérico. Quem enviava um
  // comprovante grande recebia "Erro interno do servidor" em vez da mensagem
  // de limite, que o CreateReceiptDto já tem mas nunca alcançava.
  describe('corpo grande demais', () => {
    it.each([
      ['pelo name da classe', Object.assign(new Error('request entity too large'), { name: 'PayloadTooLargeError' })],
      ['pelo type do raw-body', Object.assign(new Error('x'), { type: 'entity.too.large' })],
      ['pelo status 413', Object.assign(new Error('x'), { status: 413 })],
      ['pelo statusCode 413', Object.assign(new Error('x'), { statusCode: 413 })],
    ])('devolve 413 com mensagem util — %s', (_caso, erro) => {
      const { host, status, json } = hostFalso();

      filter.catch(erro, host);

      expect(status).toHaveBeenCalledWith(HttpStatus.PAYLOAD_TOO_LARGE);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 413,
          message: expect.stringContaining('muito grande'),
        }),
      );
    });

    it('não confunde erro comum com corpo grande', () => {
      const { host, status } = hostFalso();

      filter.catch(new Error('qualquer outra falha'), host);

      expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    });
  });

  it('não expõe detalhe interno em erro desconhecido, e loga o stack', () => {
    const { host, json } = hostFalso();
    const erro = new Error("Can't reach database server at `db.host:5432`");

    filter.catch(erro, host);

    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Erro interno do servidor',
    });
    expect(JSON.stringify(json.mock.calls)).not.toContain('db.host');
    expect(logger).toHaveBeenCalled();
  });

  it('não quebra com exceção que não é objeto', () => {
    const { host, status } = hostFalso();

    expect(() => filter.catch('falha em string', host)).not.toThrow();
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
  });
});
