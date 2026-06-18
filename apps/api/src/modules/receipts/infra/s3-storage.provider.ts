import { Injectable } from '@nestjs/common';

@Injectable()
export class S3StorageProvider {
  async upload(buffer: Buffer, key: string, contentType: string): Promise<string> {
    throw new Error('S3StorageProvider não configurado. Configure as variáveis AWS_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY.');
  }

  async delete(key: string): Promise<void> {
    throw new Error('S3StorageProvider não configurado.');
  }

  getPublicUrl(key: string): string {
    const bucket = process.env.AWS_BUCKET ?? 'tradescore';
    const region = process.env.AWS_REGION ?? 'us-east-1';
    return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
  }
}
