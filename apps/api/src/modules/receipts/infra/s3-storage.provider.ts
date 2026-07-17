import { Injectable } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const DEFAULT_SIGNED_URL_TTL_SECONDS = 900; // 15min — comprovantes podem ter dado sensível
// (conta bancária, CPF), então a URL nunca fica válida por muito tempo depois de gerada.

interface S3Config {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function getConfig(): S3Config | null {
  const bucket = process.env.AWS_BUCKET;
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

  if (!bucket || !region || !accessKeyId || !secretAccessKey) return null;
  return { bucket, region, accessKeyId, secretAccessKey };
}

// Bucket privado, de propósito — comprovantes de pagamento podem conter dado
// sensível (conta bancária, CPF), então nunca ficam publicamente acessíveis por
// URL fixa. Toda leitura passa por getSignedUrl(), que expira sozinha.
@Injectable()
export class S3StorageProvider {
  private client: S3Client | null = null;

  // Sem credenciais configuradas, quem chama decide o fallback (ver
  // CreateReceiptsUseCase) — não lança aqui, pra não forçar AWS em ambientes de
  // dev que nunca precisaram disso até agora.
  isConfigured(): boolean {
    return getConfig() !== null;
  }

  private getClient(): { client: S3Client; bucket: string } {
    const config = getConfig();
    if (!config) {
      throw new Error(
        'S3StorageProvider não configurado. Defina AWS_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY.',
      );
    }
    if (!this.client) {
      this.client = new S3Client({
        region: config.region,
        credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      });
    }
    return { client: this.client, bucket: config.bucket };
  }

  async upload(buffer: Buffer, key: string, contentType: string): Promise<void> {
    const { client, bucket } = this.getClient();
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: buffer, ContentType: contentType }));
  }

  async delete(key: string): Promise<void> {
    const { client, bucket } = this.getClient();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  async getSignedUrl(key: string, expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS): Promise<string> {
    const { client, bucket } = this.getClient();
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }
}
