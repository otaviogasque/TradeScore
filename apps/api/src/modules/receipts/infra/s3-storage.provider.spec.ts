import { S3StorageProvider } from './s3-storage.provider';

const mockSend = jest.fn();
jest.mock('@aws-sdk/client-s3', () => {
  const actual = jest.requireActual('@aws-sdk/client-s3');
  return {
    ...actual,
    S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
  };
});

const mockGetSignedUrl = jest.fn();
jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: (...args: any[]) => mockGetSignedUrl(...args),
}));

describe('S3StorageProvider', () => {
  let provider: S3StorageProvider;

  beforeEach(() => {
    jest.clearAllMocks();
    provider = new S3StorageProvider();
  });

  afterEach(() => {
    delete process.env.AWS_BUCKET;
    delete process.env.AWS_REGION;
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
  });

  describe('isConfigured', () => {
    it('retorna false quando faltam variáveis de ambiente', () => {
      expect(provider.isConfigured()).toBe(false);
    });

    it('retorna true quando todas as variáveis estão definidas', () => {
      process.env.AWS_BUCKET = 'bucket';
      process.env.AWS_REGION = 'us-east-1';
      process.env.AWS_ACCESS_KEY_ID = 'key';
      process.env.AWS_SECRET_ACCESS_KEY = 'secret';
      expect(provider.isConfigured()).toBe(true);
    });
  });

  describe('sem configuração', () => {
    it('upload lança erro claro', async () => {
      await expect(provider.upload(Buffer.from('x'), 'key', 'application/pdf')).rejects.toThrow(
        'S3StorageProvider não configurado',
      );
    });

    it('getSignedUrl lança erro claro', async () => {
      await expect(provider.getSignedUrl('key')).rejects.toThrow('S3StorageProvider não configurado');
    });
  });

  describe('com configuração', () => {
    beforeEach(() => {
      process.env.AWS_BUCKET = 'meu-bucket';
      process.env.AWS_REGION = 'sa-east-1';
      process.env.AWS_ACCESS_KEY_ID = 'key';
      process.env.AWS_SECRET_ACCESS_KEY = 'secret';
    });

    it('upload envia PutObjectCommand com bucket/key/body/contentType corretos', async () => {
      mockSend.mockResolvedValue({});

      await provider.upload(Buffer.from('conteudo'), 'receipts/neg-1/abc.pdf', 'application/pdf');

      expect(mockSend).toHaveBeenCalledTimes(1);
      const command = mockSend.mock.calls[0][0];
      expect(command.input).toEqual(
        expect.objectContaining({ Bucket: 'meu-bucket', Key: 'receipts/neg-1/abc.pdf', ContentType: 'application/pdf' }),
      );
    });

    it('delete envia DeleteObjectCommand com a key correta', async () => {
      mockSend.mockResolvedValue({});

      await provider.delete('receipts/neg-1/abc.pdf');

      const command = mockSend.mock.calls[0][0];
      expect(command.input).toEqual(expect.objectContaining({ Bucket: 'meu-bucket', Key: 'receipts/neg-1/abc.pdf' }));
    });

    it('getSignedUrl gera a URL com TTL padrão de 15 minutos', async () => {
      mockGetSignedUrl.mockResolvedValue('https://signed-url.example.com/x');

      const url = await provider.getSignedUrl('receipts/neg-1/abc.pdf');

      expect(url).toBe('https://signed-url.example.com/x');
      expect(mockGetSignedUrl).toHaveBeenCalledWith(expect.anything(), expect.anything(), { expiresIn: 900 });
    });

    it('getSignedUrl aceita um TTL customizado', async () => {
      mockGetSignedUrl.mockResolvedValue('https://signed-url.example.com/x');

      await provider.getSignedUrl('key', 60);

      expect(mockGetSignedUrl).toHaveBeenCalledWith(expect.anything(), expect.anything(), { expiresIn: 60 });
    });
  });
});
