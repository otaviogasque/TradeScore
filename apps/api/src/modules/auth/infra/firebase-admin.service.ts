import { Injectable } from '@nestjs/common';
import * as admin from 'firebase-admin';

@Injectable()
export class FirebaseAdminService {
  private app: admin.app.App | null = null;

  private getApp(): admin.app.App {
    if (this.app) return this.app;

    if (admin.apps.length) {
      this.app = admin.apps[0]!;
      return this.app;
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('Firebase Admin não configurado — defina FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY.');
    }

    this.app = admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    });

    return this.app;
  }

  private getAuth(): admin.auth.Auth {
    return this.getApp().auth();
  }

  async verifyIdToken(idToken: string): Promise<admin.auth.DecodedIdToken> {
    return this.getAuth().verifyIdToken(idToken);
  }

  async createSessionCookie(idToken: string, expiresInMs: number): Promise<string> {
    return this.getAuth().createSessionCookie(idToken, { expiresIn: expiresInMs });
  }

  async verifySessionCookie(sessionCookie: string): Promise<admin.auth.DecodedIdToken> {
    return this.getAuth().verifySessionCookie(sessionCookie, true);
  }
}
