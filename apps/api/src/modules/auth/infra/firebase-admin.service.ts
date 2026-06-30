import { Injectable } from '@nestjs/common';

@Injectable()
export class FirebaseAdminService {
  private initialized = false;

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    const { initializeApp, getApps, cert } = await import('firebase-admin/app');
    const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
    if (!getApps().length && FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
      initializeApp({
        credential: cert({
          projectId: FIREBASE_PROJECT_ID,
          clientEmail: FIREBASE_CLIENT_EMAIL,
          privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
      });
    }
    this.initialized = true;
  }

  private async getAuth() {
    await this.ensureInitialized();
    const { getApps } = await import('firebase-admin/app');
    const { getAuth } = await import('firebase-admin/auth');
    if (!getApps().length) {
      throw new Error(
        'Firebase Admin não configurado. Adicione FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY.',
      );
    }
    return getAuth();
  }

  async verifyIdToken(token: string) {
    const auth = await this.getAuth();
    return auth.verifyIdToken(token);
  }

  // Cria um session cookie HTTP-Only com a duração informada em ms.
  // Referência: https://firebase.google.com/docs/auth/admin/manage-cookies
  async createSessionCookie(idToken: string, expiresInMs: number): Promise<string> {
    const auth = await this.getAuth();
    return auth.createSessionCookie(idToken, { expiresIn: expiresInMs });
  }

  // Verifica o session cookie — checkRevoked: true invalida tokens revogados.
  async verifySessionCookie(sessionCookie: string) {
    const auth = await this.getAuth();
    return auth.verifySessionCookie(sessionCookie, true);
  }
}
