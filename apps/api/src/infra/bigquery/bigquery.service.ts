import { Injectable } from '@nestjs/common';
import { BigQuery } from '@google-cloud/bigquery';

@Injectable()
export class BigQueryService {
  private client: BigQuery | null = null;

  getClient(): BigQuery {
    if (this.client) return this.client;

    // Prefer full service account JSON (mesmo padrão do FirebaseAdminService)
    const serviceAccountJson = process.env.BIGQUERY_SERVICE_ACCOUNT;
    if (serviceAccountJson) {
      const credentials = JSON.parse(serviceAccountJson);
      this.client = new BigQuery({
        projectId: credentials.project_id,
        credentials,
      });
      return this.client;
    }

    const projectId = process.env.BIGQUERY_PROJECT_ID;
    const clientEmail = process.env.BIGQUERY_CLIENT_EMAIL;
    const privateKey = process.env.BIGQUERY_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error(
        'BigQuery não configurado — defina BIGQUERY_SERVICE_ACCOUNT ou BIGQUERY_PROJECT_ID, BIGQUERY_CLIENT_EMAIL e BIGQUERY_PRIVATE_KEY.',
      );
    }

    this.client = new BigQuery({
      projectId,
      credentials: { client_email: clientEmail, private_key: privateKey },
    });
    return this.client;
  }

}
