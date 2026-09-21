import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  // Esta é a garantia que impede a regressão original: um $connect() que lança
  // durante o onModuleInit abortava o app.init() e fazia todo /api/* responder
  // 503 "falha na inicialização", inclusive rotas que não tocam o banco.
  it('não propaga falha de conexão no onModuleInit', async () => {
    const service = new PrismaService();
    const error = new Error("Can't reach database server at `db.host:5432`");
    jest.spyOn(service, '$connect').mockRejectedValue(error);
    const logged = jest
      .spyOn((service as unknown as { logger: { error: jest.Mock } }).logger, 'error')
      .mockImplementation(() => undefined);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalled();
  });

  it('conecta normalmente quando o banco está disponível', async () => {
    const service = new PrismaService();
    const connect = jest.spyOn(service, '$connect').mockResolvedValue(undefined);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(connect).toHaveBeenCalledTimes(1);
  });
});
